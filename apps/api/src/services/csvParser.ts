import Papa from 'papaparse';
import { fail, ok, type Result } from '@civic/core';
import { failFromError } from '../utils/errorParser.js';

// Reads an uploaded CSV into a header row and data rows with papaparse. Every cell stays text; the
// officer's mapping and @civic/core decide what each cell means.

export interface CsvFile { name: string; bytes: Uint8Array }
export interface CsvTable { headers: string[]; rows: string[][] }

const MAX_CSV_BYTES = 5 * 1024 * 1024;
const MAX_DATA_ROWS = 20_000;
const NOT_CSV = 'Please upload a CSV file.';
const TOO_LARGE = 'This file is too large. The limit is 5 MB.';
const TOO_MANY_ROWS = 'This file has more than 20,000 rows. Please split it.';
const NO_ROWS = 'This file has no rows to test.';

/** Splits CSV text into rows of cells; 'greedy' also drops lines of only commas or spaces. */
function parseLines(text: string): string[][] {
  // papaparse lists quote and delimiter problems in errors but still returns every row it could read;
  // a one-column file always reports an undetectable delimiter, so errors are not treated as fatal.
  return Papa.parse<string[]>(text, { header: false, skipEmptyLines: 'greedy' }).data;
}

/** Splits parsed lines into trimmed headers and data rows, refusing a file with no data rows or too many. */
function toTable(lines: string[][]): Result<CsvTable> {
  const [headerRow, ...rows] = lines;
  if (!headerRow || rows.length === 0) return fail(NO_ROWS, 'no_rows');
  if (rows.length > MAX_DATA_ROWS) return fail(TOO_MANY_ROWS, 'too_many_rows');
  return ok({ headers: headerRow.map((cell) => cell.trim()), rows });
}

/** Reads an uploaded CSV; refuses other file names, files over 5 MB, empty files and over 20,000 rows. Never throws. */
export function parseCsv(file: CsvFile): Result<CsvTable> {
  if (!file.name.toLowerCase().endsWith('.csv')) return fail(NOT_CSV, 'not_csv');
  if (file.bytes.byteLength > MAX_CSV_BYTES) return fail(TOO_LARGE, 'too_large');
  try {
    // TextDecoder drops a leading byte-order mark, which Excel adds to CSV exports.
    return toTable(parseLines(new TextDecoder().decode(file.bytes)));
  } catch (cause) {
    return failFromError(cause);
  }
}
