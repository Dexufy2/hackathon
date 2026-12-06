import {
  FactKeySchema, fail, guessMapping, isBlankRow, ok, rowsToCitizens,
  type FactKey, type Population, type Project, type RejectedRow, type Result,
} from '@civic/core';
import { parseCsv, type CsvFile } from '../../services/csvParser.js';
import { loadProject, updateProject } from '../../services/projectStore.js';
import { loadRows, saveRows } from '../../services/uploadStore.js';

// Private population: the officer uploads their own CSV, then says which column holds which fact. The rows
// stay in the upload store; the project keeps only the file name, the row count and the mapping. A new upload
// clears a saved private population, so the new file is always mapped before it is used. A mapping can be
// checked without saving it, and saved once the officer chooses the list; both run the same reading.

export interface CsvPreview { headers: string[]; guessedMapping: Record<string, FactKey>; preview: string[][] }
export interface MappingSummary { rowCount: number; accepted: number; rejected: RejectedRow[]; missingByColumn: Record<string, number> }

const PREVIEW_ROWS = 5;
const NO_INCOME = 'Pick the column that holds household income.';
const NO_USABLE_ROWS = 'None of these rows can be used. Check what each column holds.';

/** Drops a saved private population, whose mapping belongs to the file being replaced; a public one stays. */
function forgetPrivatePopulation(project: Project): Result<Project> {
  return ok(project.population?.mode === 'private' ? { ...project, population: undefined } : project);
}

/** Reads an uploaded CSV, keeps its rows for the project, and returns its headers, a guessed mapping and the first rows. */
export async function uploadPopulationCsv(projectId: string, file: CsvFile): Promise<Result<CsvPreview>> {
  const table = parseCsv(file);
  if (!table.ok) return table;
  // Cleared before the new rows are saved, so an old mapping never meets new rows, even if the save fails.
  const cleared = await updateProject(projectId, forgetPrivatePopulation);
  if (!cleared.ok) return cleared;
  const { headers, rows } = table.data;
  const saved = await saveRows(projectId, { fileName: file.name, headers, rows });
  if (!saved.ok) return saved;
  return ok({ headers, guessedMapping: guessMapping(headers), preview: rows.slice(0, PREVIEW_ROWS) });
}

/** Checks that each mapped column is in the file and holds a known fact, and that one column holds household income. */
function checkMapping(headers: string[], mapping: Record<string, string>): Result<Record<string, FactKey>> {
  const pairs: [string, FactKey][] = [];
  for (const [column, fact] of Object.entries(mapping)) {
    if (!headers.includes(column)) return fail(`This file has no column called "${column}".`, 'invalid_input');
    const key = FactKeySchema.safeParse(fact);
    if (!key.success) return fail(`Choose what the column "${column}" holds.`, 'invalid_input');
    pairs.push([column, key.data]);
  }
  if (!pairs.some(([, key]) => key === 'householdIncome')) return fail(NO_INCOME, 'invalid_input');
  return ok(Object.fromEntries(pairs));
}

/** Counts the rows whose cell in one column is blank; a row too short to reach the column counts as blank. */
function countBlank(rows: string[][], column: number): number {
  return rows.filter((row) => (row[column] ?? '').trim() === '').length;
}

/** Counts the blank cells in each mapped column of the given rows. */
function countMissing(headers: string[], rows: string[][], mapping: Record<string, FactKey>): Record<string, number> {
  return Object.fromEntries(Object.keys(mapping).map((column) => [column, countBlank(rows, headers.indexOf(column))]));
}

/** The private population a mapping would save, and the quality summary of the rows it reads. */
interface PrivateList { population: Population; summary: MappingSummary }

/** Reads the stored rows with the officer's mapping and sums up what was read, saving nothing. */
async function readPrivateList(projectId: string, mapping: Record<string, string>): Promise<Result<PrivateList>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const upload = await loadRows(projectId);
  if (!upload.ok) return upload;
  const { fileName, headers, rows } = upload.data;
  const checked = checkMapping(headers, mapping);
  if (!checked.ok) return checked;
  const read = rowsToCitizens(rows, headers, checked.data);
  // Blank rows are kept in the store so row numbers match the file, but they are not rows to test.
  const filled = rows.filter((row) => !isBlankRow(row));
  return ok({
    population: { mode: 'private', fileName, rowCount: filled.length, mapping: checked.data },
    summary: { rowCount: filled.length, accepted: read.citizens.length, rejected: read.rejected, missingByColumn: countMissing(headers, filled, checked.data) },
  });
}

/** Checks the stored rows with the officer's mapping and sums up what was read, leaving the project as it was. */
export async function checkPrivateColumns(projectId: string, mapping: Record<string, string>): Promise<Result<MappingSummary>> {
  const list = await readPrivateList(projectId, mapping);
  return list.ok ? ok(list.data.summary) : list;
}

/** Checks the stored rows with the officer's mapping, saves them as the private population, and sums up what was read. */
export async function mapPrivateColumns(projectId: string, mapping: Record<string, string>): Promise<Result<MappingSummary>> {
  const list = await readPrivateList(projectId, mapping);
  if (!list.ok) return list;
  if (list.data.summary.accepted === 0) return fail(NO_USABLE_ROWS, 'no_rows');
  const saved = await updateProject(projectId, (project) => ok({ ...project, population: list.data.population }));
  return saved.ok ? ok(list.data.summary) : saved;
}
