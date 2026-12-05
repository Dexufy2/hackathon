import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DataPackSchema, estimateShareBelow } from '@civic/core';
import type { DataPack, NationalData, PercentileBin, StateCode, StateData } from '@civic/core';

// Builds apps/api/data/datapack-my.json from four OpenDOSM datasets: household income percentiles (by
// state and for Malaysia), household counts by state, and household internet access. Each dataset keeps
// only its latest year. The live API ignores `offset`, so each dataset comes in one request with a large
// `limit`; a full page would mean rows were cut off, so the build stops. Anything unexpected in the data
// (an unmapped state, a missing bound, a missing state) stops the build too. Run: `npm run datapack`.

const API = 'https://api.data.gov.my/data-catalogue/';
const CATALOGUE = 'https://open.dosm.gov.my/data-catalogue/';
const LIMIT = 100_000;
const TIMEOUT_MS = 15_000;
const RETRIES = 3;
const RETRY_WAIT_MS = 2_000;
const CHECK_LIMIT = 4670;
const OUT_FILE = new URL('../apps/api/data/datapack-my.json', import.meta.url);
const BOUND_VARIABLES = ['minimum', 'maximum'];
const NATIONAL_NAME = 'Malaysia';

const STATE_CODES = new Map<string, StateCode>([
  ['Johor', 'JHR'], ['Kedah', 'KDH'], ['Kelantan', 'KTN'], ['Melaka', 'MLK'], ['Negeri Sembilan', 'NSN'],
  ['Pahang', 'PHG'], ['Perak', 'PRK'], ['Perlis', 'PLS'], ['Pulau Pinang', 'PNG'], ['Sabah', 'SBH'],
  ['Sarawak', 'SWK'], ['Selangor', 'SGR'], ['Terengganu', 'TRG'], ['W.P. Kuala Lumpur', 'KUL'],
  ['W.P. Labuan', 'LBN'], ['W.P. Putrajaya', 'PJY'],
]);
const EAST: StateCode[] = ['SBH', 'SWK', 'LBN'];

type AreaCode = StateCode | 'MY';
type Row = Record<string, unknown>;
interface IncomeRow { area: AreaCode; bound: string; income: number | null }
interface Latest<T> { id: string; year: number; byArea: Map<AreaCode, T> }
interface Inputs { incomes: Latest<PercentileBin[]>; households: Latest<number>; internet: Latest<number> }
type AreaFigures = Omit<StateData, 'code' | 'name' | 'region'>;

/** An HTTP response that wasn't OK, keeping its status so a 429 can be retried. */
class HttpError extends Error {
  status: number;
  constructor(status: number, url: string) {
    super(`HTTP ${status} for ${url}`);
    this.status = status;
  }
}

/** Fetches one URL as JSON with a 15 s timeout. */
async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new HttpError(response.status, url);
  return response.json();
}

/** Tells whether a failed request is worth another try: a 429 or a network error (a timeout included), not another HTTP status. */
function isRetryable(error: unknown): boolean {
  return !(error instanceof HttpError) || error.status === 429;
}

/** Runs a request once, catching its error as a value. */
async function settle<T>(request: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try {
    return { ok: true, value: await request() };
  } catch (error) {
    return { ok: false, error };
  }
}

/** Runs a request, retrying up to three times after a short wait on a 429 or a network error. */
async function withRetries<T>(request: () => Promise<T>, label: string): Promise<T> {
  for (let retry = 1; retry <= RETRIES; retry += 1) {
    const outcome = await settle(request);
    if (outcome.ok) return outcome.value;
    if (!isRetryable(outcome.error)) throw outcome.error;
    console.warn(`${label}: ${String(outcome.error)}; retry ${retry} of ${RETRIES}`);
    await wait(RETRY_WAIT_MS * retry);
  }
  return request();
}

/** Checks that one item of an API response is an object. */
function asRow(item: unknown, id: string): Row {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error(`${id}: a row is not an object: ${JSON.stringify(item)}`);
  return item as Row;
}

/** Fetches every row of one dataset in one request; an empty or full page stops the build. */
async function fetchRows(id: string): Promise<Row[]> {
  const body = await withRetries(() => fetchJson(`${API}?id=${id}&limit=${LIMIT}`), id);
  if (!Array.isArray(body) || body.length === 0) throw new Error(`${id}: expected a list of rows, got ${JSON.stringify(body).slice(0, 200)}`);
  if (body.length >= LIMIT) throw new Error(`${id}: ${body.length} rows reached the limit of ${LIMIT}, so rows may be missing`);
  const rows = body.map(item => asRow(item, id));
  console.log(`${id}: ${rows.length} rows; fields ${Object.keys(rows[0] ?? {}).join(', ')}`);
  return rows;
}

/** Reads a text field of an API row, or stops the build naming the row. */
function textField(row: Row, name: string): string {
  const value = row[name];
  if (typeof value !== 'string') throw new Error(`Expected text in "${name}": ${JSON.stringify(row)}`);
  return value;
}

/** Reads a number field of an API row that may be null, or stops the build naming the row. */
function nullableNumber(row: Row, name: string): number | null {
  const value = row[name];
  if (value === null || typeof value === 'number') return value;
  throw new Error(`Expected a number in "${name}": ${JSON.stringify(row)}`);
}

/** Reads a number field of an API row that must be present, or stops the build naming the row. */
function numberField(row: Row, name: string): number {
  const value = nullableNumber(row, name);
  if (value === null) throw new Error(`Expected a number in "${name}": ${JSON.stringify(row)}`);
  return value;
}

/** Reads the year of a row's 'YYYY-MM-DD' date. */
function yearOf(row: Row): number {
  const year = Number(textField(row, 'date').slice(0, 4));
  if (!Number.isInteger(year)) throw new Error(`Unreadable date: ${JSON.stringify(row)}`);
  return year;
}

/** Maps a DOSM area name to its code: 'Malaysia' is the nation, and an unmapped name stops the build. */
function areaCode(name: string): AreaCode {
  if (name === NATIONAL_NAME) return 'MY';
  const code = STATE_CODES.get(name);
  if (!code) throw new Error(`Unmapped state name "${name}"`);
  return code;
}

/** Reads the state of a row as an area code. */
function stateOf(row: Row): AreaCode {
  return areaCode(textField(row, 'state'));
}

/** Keeps the rows of a dataset's latest year, with that year. */
function latestRows(rows: Row[]): { year: number; rows: Row[] } {
  const year = rows.reduce((latest, row) => Math.max(latest, yearOf(row)), 0);
  return { year, rows: rows.filter(row => yearOf(row) === year) };
}

/** Groups income rows by area. */
function groupByArea(rows: IncomeRow[]): Map<AreaCode, IncomeRow[]> {
  const groups = new Map<AreaCode, IncomeRow[]>();
  for (const row of rows) {
    const group = groups.get(row.area);
    if (group) group.push(row);
    else groups.set(row.area, [row]);
  }
  return groups;
}

/** Builds one percentile bin; only p1's minimum (read as 0) and p100's maximum (no upper bound) may be empty. */
function binAt(area: AreaCode, bounds: Map<string, number | null>, p: number): PercentileBin {
  const min = bounds.get(`minimum ${p}`);
  const max = bounds.get(`maximum ${p}`);
  if (min === undefined || max === undefined) throw new Error(`${area}: percentile ${p} has no minimum or maximum`);
  if ((min === null && p !== 1) || (max === null && p !== 100)) throw new Error(`${area}: percentile ${p} has an empty bound`);
  return { p, min: min ?? 0, max };
}

/** Builds an area's 100 bins from its minimum and maximum rows; anything but exactly 100 percentiles stops the build. */
function buildBins(area: AreaCode, rows: IncomeRow[]): PercentileBin[] {
  const bounds = new Map(rows.map(row => [row.bound, row.income]));
  if (bounds.size !== rows.length) throw new Error(`${area}: a percentile bound appears twice`);
  if (bounds.size !== 200) throw new Error(`${area}: expected 200 bounds (100 percentiles), found ${bounds.size}`);
  return Array.from({ length: 100 }, (_, index) => binAt(area, bounds, index + 1));
}

/** Builds each area's income bins from the latest year of a percentile dataset. */
function buildIncomes(id: string, rows: Row[], areaOf: (row: Row) => AreaCode): Latest<PercentileBin[]> {
  const latest = latestRows(rows);
  const bounds = latest.rows.filter(row => BOUND_VARIABLES.includes(textField(row, 'variable')));
  const incomeRows = bounds.map(row => ({
    area: areaOf(row),
    bound: `${textField(row, 'variable')} ${numberField(row, 'percentile')}`,
    income: nullableNumber(row, 'income'),
  }));
  const byArea = new Map([...groupByArea(incomeRows)].map(([area, group]) => [area, buildBins(area, group)] as const));
  return { id, year: latest.year, byArea };
}

/** Maps each row's area to one number field; two rows for one area stop the build. */
function areaValues(rows: Row[], field: string): Map<AreaCode, number> {
  const values = new Map<AreaCode, number>();
  for (const row of rows) {
    const area = stateOf(row);
    if (values.has(area)) throw new Error(`Two rows for ${area} in one year: ${JSON.stringify(row)}`);
    values.set(area, numberField(row, field));
  }
  return values;
}

/** Builds each state's household count for the latest year, and the nation's as their sum. */
function buildHouseholds(id: string, rows: Row[]): Latest<number> {
  const latest = latestRows(rows);
  const byArea = areaValues(latest.rows, 'households');
  if (byArea.has('MY')) throw new Error(`${id} has its own Malaysia row; expected states only`);
  byArea.set('MY', [...byArea.values()].reduce((sum, count) => sum + count, 0));
  return { id, year: latest.year, byArea };
}

/** Builds each area's percentage of households with internet access, from the latest year's overall figures. */
function buildInternet(id: string, rows: Row[]): Latest<number> {
  const latest = latestRows(rows.filter(row => textField(row, 'strata') === 'overall'));
  return { id, year: latest.year, byArea: areaValues(latest.rows, 'proportion') };
}

/** Finds one area's entry in a dataset's latest year, or stops the build. */
function entryFor<T>(latest: Latest<T>, area: AreaCode): T {
  const entry = latest.byArea.get(area);
  if (entry === undefined) throw new Error(`${latest.id} (${latest.year}) has nothing for ${area}`);
  return entry;
}

/** Builds the figures a state and the nation share, citing each dataset used with its year. */
function buildArea(area: AreaCode, inputs: Inputs): AreaFigures {
  const { incomes, households, internet } = inputs;
  return {
    incomeYear: incomes.year,
    incomePercentiles: entryFor(incomes, area),
    households: { year: households.year, count: entryFor(households, area) },
    internetAccessPct: { year: internet.year, value: entryFor(internet, area) },
    sources: [incomes, households, internet].map(latest => `${CATALOGUE}${latest.id} (${latest.year})`),
  };
}

/** Builds one state's data from its DOSM name and code. */
function buildState(name: string, code: StateCode, inputs: Inputs): StateData {
  return { code, name, region: EAST.includes(code) ? 'east' : 'west', ...buildArea(code, inputs) };
}

/** Builds the national figures: Malaysia's own income percentiles and the state totals. */
function buildNational(inputs: Inputs): NationalData {
  return { code: 'MY', name: NATIONAL_NAME, ...buildArea('MY', inputs) };
}

/** Writes the pack as pretty JSON, creating the folder if needed. */
async function writePack(pack: DataPack): Promise<void> {
  await mkdir(new URL('.', OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, `${JSON.stringify(pack, null, 2)}\n`, 'utf8');
}

/** Prints what was written and the Appendix A check: Sarawak's and Malaysia's share under RM4,670. */
function printSummary(pack: DataPack): void {
  const sarawak = pack.states.find(state => state.code === 'SWK')?.incomePercentiles ?? [];
  const { national } = pack;
  console.log(`Wrote ${fileURLToPath(OUT_FILE)}: ${pack.states.length} states + national`);
  console.log(`Years: income ${national.incomeYear}, households ${national.households?.year}, internet ${national.internetAccessPct?.year}`);
  console.log('Sarawak p40, p41:', sarawak[39], sarawak[40]);
  console.log(`Sarawak < RM${CHECK_LIMIT}:`, estimateShareBelow(sarawak, CHECK_LIMIT, '<'));
  console.log(`Malaysia < RM${CHECK_LIMIT}:`, estimateShareBelow(national.incomePercentiles, CHECK_LIMIT, '<'));
}

/** Fetches the four datasets one after another, builds and validates the pack, writes it and prints the check. */
async function main(): Promise<void> {
  const stateIncomes = buildIncomes('hies_state_percentile', await fetchRows('hies_state_percentile'), stateOf);
  const nationalIncomes = buildIncomes('hies_malaysia_percentile', await fetchRows('hies_malaysia_percentile'), () => 'MY');
  const households = buildHouseholds('hh_profile_state', await fetchRows('hh_profile_state'));
  const internet = buildInternet('hh_access_internet', await fetchRows('hh_access_internet'));
  const pack = DataPackSchema.parse({
    builtAt: new Date().toISOString(),
    national: buildNational({ incomes: nationalIncomes, households, internet }),
    states: [...STATE_CODES].map(([name, code]) => buildState(name, code, { incomes: stateIncomes, households, internet })),
  });
  await writePack(pack);
  printSummary(pack);
}

main().catch((error: unknown) => {
  console.error('Data pack build failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
