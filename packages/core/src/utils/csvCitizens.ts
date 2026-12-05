import type { Citizen, Fact, FactKey, FactValue, HouseholdType, StateCode } from '../types/citizen.js';
import { FactKeySchema, StateCodeSchema } from '../types/citizen.js';
import { FACT_LABELS } from './factLabels.js';
import { pickName } from './malaysianNames.js';

// Turns rows from an officer's own CSV into citizens. Headers are matched to facts by Malay and English
// keywords. Cells are read leniently: RM amounts, ya/tidak, state names, Malay household words. Every
// citizen has all ten facts: a mapped, readable cell is from data; a blank cell or an unmapped fact is
// unknown. A blank household income, or any non-blank cell that can't be read, rejects the whole row.

export type NormalisedValue = { ok: true; value: FactValue } | { ok: false; reason: string };
export interface RejectedRow { row: number; reason: string }
export interface RowsOutcome { citizens: Citizen[]; rejected: RejectedRow[] }

type Parser = (text: string) => FactValue | undefined;
type CellOutcome = { ok: true; fact: Fact } | { ok: false; reason: string };
type RowOutcome = { ok: true; facts: Fact[] } | { ok: false; reason: string };

const YES_WORDS = ['ya', 'yes', 'y', 'true', '1'];
const NO_WORDS = ['tidak', 'no', 'n', 'false', '0'];

// Words are compared after simplifyWords (lowercase, punctuation as spaces). State names drop any "W.P." prefix.
const STATE_WORDS: Record<StateCode, string[]> = {
  JHR: ['johor'], KDH: ['kedah'], KTN: ['kelantan'], MLK: ['melaka', 'malacca'], NSN: ['negeri sembilan'],
  PHG: ['pahang'], PRK: ['perak'], PLS: ['perlis'], PNG: ['pulau pinang', 'penang'], SGR: ['selangor'],
  TRG: ['terengganu'], KUL: ['kuala lumpur', 'kl'], PJY: ['putrajaya'], SBH: ['sabah'], SWK: ['sarawak'], LBN: ['labuan'],
};
const HOUSEHOLD_WORDS: Record<HouseholdType, string[]> = {
  married: ['married', 'berkahwin', 'kahwin'],
  single_parent: ['single parent', 'ibu tunggal', 'bapa tunggal'],
  widowed: ['widowed', 'widow', 'widower', 'balu', 'duda'],
  divorced: ['divorced', 'bercerai', 'cerai'],
  single: ['single', 'bujang'],
};
const APP_WORDS: Record<'usable' | 'not_usable', string[]> = { usable: ['usable', ...YES_WORDS], not_usable: ['not usable', ...NO_WORDS] };
const DAY_WORDS: Record<'in_window' | 'after_deadline', string[]> = { in_window: ['in window'], after_deadline: ['after deadline'] };

// Header keywords per fact, matched as whole words, tried in this order. Household type needs its own
// phrases so that "Pendapatan Isi Rumah" (household income) never reads as a household type.
const HEADER_WORDS: [FactKey, string[]][] = [
  ['householdIncome', ['income', 'pendapatan', 'gaji', 'salary', 'wage']],
  ['householdType', ['household type', 'jenis isi rumah', 'marital status', 'status perkahwinan', 'family type', 'jenis keluarga']],
  ['state', ['state', 'negeri']],
  ['age', ['age', 'umur', 'usia']],
  ['eligibleChildren', ['children', 'child', 'anak', 'tanggungan', 'dependants', 'dependents']],
  ['onRecipientList', ['recipient', 'penerima', 'senarai']],
  ['appAccess', ['app', 'aplikasi']],
  ['counterReachable', ['counter', 'kaunter']],
  ['hasHelper', ['helper', 'help', 'pembantu', 'penjaga', 'caregiver']],
  ['actsOnDay', ['act', 'acts', 'bertindak', 'tindakan', 'deadline', 'tarikh akhir']],
];

/** Lowercases text and turns each run of punctuation, underscores, dashes or spaces into one space. */
function simplifyWords(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Builds a lookup from each word to the value it names. */
function wordIndex<V extends string>(lists: Record<V, string[]>): Map<string, V> {
  const pairs = (Object.entries(lists) as [V, string[]][]).flatMap(([value, words]) => words.map(word => [word, value] as const));
  return new Map(pairs);
}

/** Makes a parser that looks the simplified text up in a word list. */
function lookUpIn<V extends string>(lists: Record<V, string[]>): Parser {
  const index = wordIndex(lists);
  return text => index.get(simplifyWords(text));
}

/** Reads a plain number of zero or more, allowing commas and spaces, such as '4,200' or '4200.00'. */
function readPlainNumber(text: string): number | undefined {
  const compact = text.replace(/[,\s]/g, '');
  return /^\d+(\.\d+)?$/.test(compact) ? Number(compact) : undefined;
}

/** Reads a ringgit amount such as 'RM 4,200'. */
function readAmount(text: string): number | undefined {
  return readPlainNumber(text.replace(/^rm/i, ''));
}

/** Reads a whole number of zero or more, such as an age or a count of children. */
function readWholeNumber(text: string): number | undefined {
  const value = readPlainNumber(text);
  return value !== undefined && Number.isInteger(value) ? value : undefined;
}

/** Reads a Malay or English yes or no. */
function readYesNo(text: string): boolean | undefined {
  const word = simplifyWords(text);
  if (YES_WORDS.includes(word)) return true;
  return NO_WORDS.includes(word) ? false : undefined;
}

const STATE_INDEX = wordIndex(STATE_WORDS);

/** Reads a state from its code, such as 'SWK', or its name, such as 'Penang' or 'W.P. Kuala Lumpur'. */
function readState(text: string): StateCode | undefined {
  const code = StateCodeSchema.safeParse(text.toUpperCase());
  if (code.success) return code.data;
  return STATE_INDEX.get(simplifyWords(text).replace(/^(w p|wp|wilayah persekutuan) /, ''));
}

const PARSERS: Record<FactKey, Parser> = {
  state: readState,
  householdIncome: readAmount,
  age: readWholeNumber,
  householdType: lookUpIn(HOUSEHOLD_WORDS),
  eligibleChildren: readWholeNumber,
  onRecipientList: readYesNo,
  appAccess: lookUpIn(APP_WORDS),
  counterReachable: readYesNo,
  hasHelper: readYesNo,
  actsOnDay: lookUpIn(DAY_WORDS),
};

/** Reads one raw cell as the value of a fact, or gives a plain reason, naming the fact, why it can't. */
export function normaliseValue(key: FactKey, raw: string): NormalisedValue {
  const text = raw.trim();
  const label = FACT_LABELS[key];
  if (text === '') return { ok: false, reason: `${label} is empty` };
  const value = PARSERS[key](text);
  return value === undefined ? { ok: false, reason: `${label} "${text}" can't be read` } : { ok: true, value };
}

/** Finds the fact a header most likely holds by whole-word keywords, or undefined. */
function guessFact(header: string): FactKey | undefined {
  const padded = ` ${simplifyWords(header)} `;
  return HEADER_WORDS.find(([, words]) => words.some(word => padded.includes(` ${word} `)))?.[0];
}

/** Guesses which fact each header holds; each fact goes to its first matching header, unmatched headers are left out. */
export function guessMapping(headers: string[]): Record<string, FactKey> {
  const taken = new Set<FactKey>();
  const pairs: [string, FactKey][] = [];
  for (const header of headers) {
    const key = guessFact(header);
    if (key === undefined || taken.has(key)) continue;
    taken.add(key);
    pairs.push([header, key]);
  }
  return Object.fromEntries(pairs);
}

/** Finds the column each mapped fact is read from; when two columns map to one fact, the first wins. */
function columnsByFact(headers: string[], mapping: Record<string, FactKey>): Map<FactKey, number> {
  const columns = new Map<FactKey, number>();
  headers.forEach((header, column) => {
    const key = Object.hasOwn(mapping, header) ? mapping[header] : undefined;
    if (key !== undefined && !columns.has(key)) columns.set(key, column);
  });
  return columns;
}

/** Makes a fact whose value isn't known. */
function unknownFact(key: FactKey): Fact {
  return { key, value: 'unknown', source: 'unknown' };
}

/** Reads one mapped cell: a blank is unknown (but a blank income rejects), an unreadable value rejects. */
function readCell(key: FactKey, raw: string): CellOutcome {
  if (raw.trim() === '' && key !== 'householdIncome') return { ok: true, fact: unknownFact(key) };
  const read = normaliseValue(key, raw);
  return read.ok ? { ok: true, fact: { key, value: read.value, source: 'data' } } : read;
}

/** Reads all ten facts of one row in the fixed fact order, or the reason the row is rejected; missing cells are blank. */
function readRow(cells: string[], columns: Map<FactKey, number>): RowOutcome {
  const facts: Fact[] = [];
  for (const key of FactKeySchema.options) {
    const column = columns.get(key);
    const cell: CellOutcome = column === undefined ? { ok: true, fact: unknownFact(key) } : readCell(key, cells[column] ?? '');
    if (!cell.ok) return cell;
    facts.push(cell.fact);
  }
  return { ok: true, facts };
}

/** Builds the citizen for one accepted row, numbered by its row so it traces back to the file. */
function rowCitizen(row: number, facts: Fact[]): Citizen {
  return {
    id: `CZ-ROW-${String(row).padStart(4, '0')}`,
    name: pickName(row).name,
    story: `From your list, row ${row}.`,
    facts,
    origin: 'private_row',
    round: 1,
    createdInVersion: 1,
  };
}

/** Turns CSV rows into citizens with a header-to-fact mapping; rows are numbered from 1, after the header. */
export function rowsToCitizens(rows: string[][], headers: string[], mapping: Record<string, FactKey>): RowsOutcome {
  const columns = columnsByFact(headers, mapping);
  const outcome: RowsOutcome = { citizens: [], rejected: [] };
  rows.forEach((cells, index) => {
    const row = index + 1;
    const read = readRow(cells, columns);
    if (read.ok) outcome.citizens.push(rowCitizen(row, read.facts));
    else outcome.rejected.push({ row, reason: read.reason });
  });
  return outcome;
}
