import type { Citizen, Citizenship, Fact, FactKey, FactValue, HouseholdType, StateCode } from '../types/citizen.js';
import { FactKeySchema, StateCodeSchema } from '../types/citizen.js';
import { FACT_LABELS } from './factLabels.js';
import { pickName } from './malaysianNames.js';

// Turns rows from an officer's own CSV into citizens. Headers are matched to facts by Malay and English
// keywords; a header that names a person, number, place, category or source, or that names two facts,
// is left for the officer to map. Cells are read leniently: RM amounts, ya/tidak, state names, Malay
// household words. Every citizen has every fact: a mapped, readable cell is from data; a blank cell, an
// unmapped fact, or a word that reads as unknown (such as janda) is unknown. A blank household income, or
// any non-blank cell that can't be read, rejects the whole row. A row with every cell blank is skipped: no
// citizen and no rejection, and the rows after it keep their own row numbers.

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
// Duda and janda mean a divorced or a widowed man or woman, so the household type can't be told from them.
const HOUSEHOLD_WORDS: Record<HouseholdType | 'unknown', string[]> = {
  married: ['married', 'berkahwin', 'kahwin'],
  single_parent: ['single parent', 'ibu tunggal', 'bapa tunggal'],
  widowed: ['widowed', 'widow', 'widower', 'balu'],
  divorced: ['divorced', 'bercerai', 'cerai'],
  single: ['single', 'bujang'],
  unknown: ['duda', 'janda'],
};
const CITIZENSHIP_WORDS: Record<Citizenship, string[]> = {
  citizen: ['citizen', 'malaysian', 'warganegara', 'warganegara malaysia', ...YES_WORDS],
  non_citizen: ['non citizen', 'not a citizen', 'bukan warganegara', 'foreigner', 'foreign', ...NO_WORDS],
};
const APP_WORDS: Record<'usable' | 'not_usable', string[]> = { usable: ['usable', ...YES_WORDS], not_usable: ['not usable', ...NO_WORDS] };
const DAY_WORDS: Record<'in_window' | 'after_deadline', string[]> = { in_window: ['in window'], after_deadline: ['after deadline'] };

// Header keywords per fact, matched as whole words. Household type, the recipient list, the helper and
// the day they act need whole phrases: "Pendapatan Isi Rumah" is an income, "Nama Penerima" is a name.
const HEADER_WORDS: Record<FactKey, string[]> = {
  state: ['state', 'negeri'],
  householdIncome: ['income', 'pendapatan', 'gaji', 'salary', 'wage'],
  age: ['age', 'umur', 'usia'],
  householdType: ['household type', 'jenis isi rumah', 'marital status', 'status perkahwinan', 'family type', 'jenis keluarga'],
  eligibleChildren: ['children', 'child', 'anak', 'tanggungan', 'dependants', 'dependents'],
  onRecipientList: ['recipient list', 'recipient status', 'senarai penerima', 'status penerima', 'dalam senarai', 'on list', 'on the list'],
  appAccess: ['app', 'aplikasi'],
  counterReachable: ['counter', 'kaunter'],
  hasHelper: ['has helper', 'has a helper', 'has someone', 'ada pembantu', 'ada penjaga'],
  actsOnDay: ['acts on day', 'when they act', 'bertindak'],
  citizenship: ['citizenship', 'kewarganegaraan', 'warganegara', 'nationality'],
};
// A header with one of these words holds a name, number, place, category or source, not the fact itself,
// as in "Nama Penerima", "No. KP", "Lokasi Kaunter", "Kategori Pendapatan" or "Sumber Pendapatan".
const QUALIFIER_WORDS = [
  'nama', 'name', 'no', 'id', 'kp', 'ic', 'alamat', 'address', 'lokasi', 'location',
  'kategori', 'category', 'kumpulan', 'group', 'sumber', 'source',
];
// Answer hints such as "(yes/no)" or "(Y/N)" say nothing about the fact, so they are dropped before matching.
const ANSWER_HINT = /(^| )(yes no|ya tidak|y n|true false)(?= |$)/g;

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
  citizenship: lookUpIn(CITIZENSHIP_WORDS),
};

/** Reads one raw cell as the value of a fact, or gives a plain reason, naming the fact, why it can't. */
export function normaliseValue(key: FactKey, raw: string): NormalisedValue {
  const text = raw.trim();
  const label = FACT_LABELS[key];
  if (text === '') return { ok: false, reason: `${label} is empty` };
  const value = PARSERS[key](text);
  return value === undefined ? { ok: false, reason: `${label} "${text}" can't be read` } : { ok: true, value };
}

/** Tells whether a padded, simplified header holds any of the words as whole words. */
function hasAnyWord(padded: string, words: string[]): boolean {
  return words.some(word => padded.includes(` ${word} `));
}

/** Finds the one fact a header holds, or undefined when it names none, names two, or carries a qualifier. */
function guessFact(header: string): FactKey | undefined {
  const padded = ` ${simplifyWords(header).replace(ANSWER_HINT, '')} `;
  if (hasAnyWord(padded, QUALIFIER_WORDS)) return undefined;
  const matches = FactKeySchema.options.filter(key => hasAnyWord(padded, HEADER_WORDS[key]));
  return matches.length === 1 ? matches[0] : undefined;
}

/** Guesses which fact each header holds; each fact goes to its first matching header, other headers are left out. */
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

/** Reads one mapped cell: a blank or a value that reads as unknown is unknown (but a blank income rejects), an unreadable value rejects. */
function readCell(key: FactKey, raw: string): CellOutcome {
  if (raw.trim() === '' && key !== 'householdIncome') return { ok: true, fact: unknownFact(key) };
  const read = normaliseValue(key, raw);
  if (!read.ok) return read;
  return { ok: true, fact: read.value === 'unknown' ? unknownFact(key) : { key, value: read.value, source: 'data' } };
}

/** Reads every fact of one row in the fixed fact order, or the reason the row is rejected; missing cells are blank. */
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

/** Tells whether every cell of a row is empty or spaces, as a blank line or a line of only commas is. */
export function isBlankRow(cells: string[]): boolean {
  return cells.every(cell => cell.trim() === '');
}

/** Turns CSV rows into citizens with a header-to-fact mapping; rows are numbered from 1, after the header, and blank rows are skipped. */
export function rowsToCitizens(rows: string[][], headers: string[], mapping: Record<string, FactKey>): RowsOutcome {
  const columns = columnsByFact(headers, mapping);
  const outcome: RowsOutcome = { citizens: [], rejected: [] };
  rows.forEach((cells, index) => {
    if (isBlankRow(cells)) return;
    const row = index + 1;
    const read = readRow(cells, columns);
    if (read.ok) outcome.citizens.push(rowCitizen(row, read.facts));
    else outcome.rejected.push({ row, reason: read.reason });
  });
  return outcome;
}
