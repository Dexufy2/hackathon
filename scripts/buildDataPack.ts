import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { DataPackSchema, estimateShareBelow } from '@civic/core';
import type {
  DataPack, DemographicsStats, EconomyStats, EducationStats, HealthcareBedsStats,
  HealthcareStaffStats, IncomeStats, InflationStats, LabourStats, NationalData,
  PercentileBin, PovertyStats, StateCode, StateData, StateDomains,
} from '@civic/core';

// Builds apps/api/data/datapack-my.json from 13 verified OpenDOSM datasets:
//   - Core (4): hies_state_percentile, hies_malaysia_percentile, hh_profile_state, hh_access_internet
//   - Multi-domain (9): hies_state, hh_poverty_state, cpi_state_inflation, population_state,
//     lfs_state_sex, completion_school_state, hospital_beds, healthcare_staff, gdp_state_real_supply
// Every dataset is checked for complete 16/16 Malaysian state coverage at its latest date/year.
// Run: `npm run datapack`.

const API = 'https://api.data.gov.my/data-catalogue/';
const CATALOGUE = 'https://open.dosm.gov.my/data-catalogue/';
const LIMIT = 100_000;
const TIMEOUT_MS = 20_000;
const RETRIES = 4;
const RETRY_WAIT_MS = 2_000;
const CHECK_LIMIT = 4670;
const OUT_FILE = new URL('../apps/api/data/datapack-my.json', import.meta.url);
const BOUND_VARIABLES = ['minimum', 'maximum'];
const NATIONAL_NAME = 'Malaysia';
const SKIP_STATE_NAMES = new Set(['Supra']);

const STATE_CODES = new Map<string, StateCode>([
  ['Johor', 'JHR'], ['Kedah', 'KDH'], ['Kelantan', 'KTN'], ['Melaka', 'MLK'], ['Negeri Sembilan', 'NSN'],
  ['Pahang', 'PHG'], ['Perak', 'PRK'], ['Perlis', 'PLS'], ['Pulau Pinang', 'PNG'], ['Sabah', 'SBH'],
  ['Sarawak', 'SWK'], ['Selangor', 'SGR'], ['Terengganu', 'TRG'], ['W.P. Kuala Lumpur', 'KUL'],
  ['W.P. Labuan', 'LBN'], ['W.P. Putrajaya', 'PJY'],
]);
const ALL_STATE_CODES: readonly StateCode[] = [...STATE_CODES.values()];
const EAST: readonly StateCode[] = ['SBH', 'SWK', 'LBN'];

const YOUTH_AGES = ['15-19', '20-24', '25-29'] as const;
const WORKING_AGES = ['15-19', '20-24', '25-29', '30-34', '35-39', '40-44', '45-49', '50-54', '55-59'] as const;
const SENIOR_AGES = ['60-64', '65-69', '70-74', '75-79', '80-84', '85+'] as const;

type AreaCode = StateCode | 'MY';
type Row = Record<string, unknown>;
interface IncomeRow { area: AreaCode; bound: string; income: number | null }
interface Latest<T> { id: string; year: number; date?: string; byArea: Map<AreaCode, T> }
interface DomainInputs {
  income: Latest<IncomeStats>;
  poverty: Latest<PovertyStats>;
  inflation: Latest<InflationStats>;
  demographics: Latest<DemographicsStats>;
  labour: Latest<LabourStats>;
  education: Latest<EducationStats>;
  hospitalBeds: Latest<HealthcareBedsStats>;
  healthcareStaff: Latest<HealthcareStaffStats>;
  economy: Latest<EconomyStats>;
}
interface Inputs {
  incomes: Latest<PercentileBin[]>;
  households: Latest<number>;
  internet: Latest<number>;
  domains: DomainInputs;
}
type AreaFigures = Omit<StateData, 'code' | 'name' | 'region'>;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function sourceUrl(id: string): string {
  return `${CATALOGUE}${id}`;
}

/** An HTTP response that wasn't OK, keeping its status so a 429 can be retried. */
class HttpError extends Error {
  status: number;
  constructor(status: number, url: string) {
    super(`HTTP ${status} for ${url}`);
    this.status = status;
  }
}

/** Fetches one URL as JSON with a timeout. */
async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new HttpError(response.status, url);
  return response.json();
}

/** Tells whether a failed request is worth another try: a 429, 5xx, or a network/timeout error. */
function isRetryable(error: unknown): boolean {
  return !(error instanceof HttpError) || error.status === 429 || error.status >= 500;
}

/** Runs a request once, catching its error as a value. */
async function settle<T>(request: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  try {
    return { ok: true, value: await request() };
  } catch (error) {
    return { ok: false, error };
  }
}

/** Runs a request, retrying with linear backoff on transient failures. */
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

/** Validates an array payload from OpenDOSM and converts each item to a Row. */
function parseRowList(body: unknown, id: string): Row[] {
  if (!Array.isArray(body) || body.length === 0) throw new Error(`${id}: expected a list of rows, got ${JSON.stringify(body).slice(0, 200)}`);
  if (body.length >= LIMIT) throw new Error(`${id}: ${body.length} rows reached the limit of ${LIMIT}, so rows may be missing`);
  return body.map(item => asRow(item, id));
}

/** Fetches every row of one dataset in one request; an empty or full page stops the build. */
async function fetchRows(id: string): Promise<Row[]> {
  const body = await withRetries(() => fetchJson(`${API}?id=${id}&limit=${LIMIT}`), id);
  const rows = parseRowList(body, id);
  console.log(`${id}: ${rows.length} rows; fields ${Object.keys(rows[0] ?? {}).join(', ')}`);
  return rows;
}

/**
 * Discovers the dataset's exact latest `date` via `sort=-date&limit=1`, then fetches all rows
 * matching that exact date. Keeps huge historical tables (such as population_state and monthly CPI)
 * compact and guarantees exact latest-date filtering.
 */
async function fetchLatestDateRows(id: string): Promise<{ date: string; year: number; rows: Row[] }> {
  const probeBody = await withRetries(() => fetchJson(`${API}?id=${id}&sort=-date&limit=1`), `${id} (latest date)`);
  const probeRows = parseRowList(probeBody, id);
  const first = probeRows[0];
  if (!first) throw new Error(`${id}: latest date probe returned no rows`);
  const date = textField(first, 'date');
  const year = yearFromDate(date, first);
  const body = await withRetries(
    () => fetchJson(`${API}?id=${id}&filter=${encodeURIComponent(`${date}@date`)}&limit=${LIMIT}`),
    `${id} (${date})`,
  );
  const rows = parseRowList(body, id).filter(row => textField(row, 'date') === date);
  if (rows.length === 0) throw new Error(`${id}: filter for latest date ${date} returned no matching rows`);
  console.log(`${id}: date=${date}, ${rows.length} rows; fields ${Object.keys(rows[0] ?? {}).join(', ')}`);
  return { date, year, rows };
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

/** Parses a 'YYYY-MM-DD' date string into its integer year. */
function yearFromDate(date: string, row: Row): number {
  if (!/^\d{4}-\d{2}-\d{2}/.test(date)) throw new Error(`Unreadable date "${date}": ${JSON.stringify(row)}`);
  const year = Number(date.slice(0, 4));
  if (!Number.isInteger(year)) throw new Error(`Unreadable date "${date}": ${JSON.stringify(row)}`);
  return year;
}

/** Reads the year of a row's 'YYYY-MM-DD' date. */
function yearOf(row: Row): number {
  return yearFromDate(textField(row, 'date'), row);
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

/** Reads the state of a row, requiring one of the 16 states (not 'Malaysia'). */
function strictStateOf(row: Row, id: string): StateCode {
  const code = stateOf(row);
  if (code === 'MY') throw new Error(`${id}: unexpected Malaysia row; expected states only`);
  return code;
}

/** Fails fast if any of the 16 Malaysian states is missing from a dataset's latest snapshot. */
function assertAllStatesPresent(id: string, period: number | string, byArea: ReadonlyMap<AreaCode, unknown>): void {
  const missing = ALL_STATE_CODES.filter(code => !byArea.has(code));
  if (missing.length > 0) {
    throw new Error(`${id} (${period}) is missing ${missing.length} state(s): ${missing.join(', ')}`);
  }
}

/** Computes a population-weighted average across all 16 states. */
function weightedStateAvg(
  values: ReadonlyMap<StateCode, number>,
  popByState: ReadonlyMap<StateCode, number>,
  label: string,
): number {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const code of ALL_STATE_CODES) {
    const val = values.get(code);
    const weight = popByState.get(code);
    if (val === undefined || weight === undefined) throw new Error(`Missing value or population weight for ${code} (${label})`);
    weightedSum += val * weight;
    totalWeight += weight;
  }
  if (totalWeight <= 0) throw new Error(`Non-positive total population weight for ${label}`);
  return weightedSum / totalWeight;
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
function buildIncomes(id: string, rows: Row[], areaOf: (row: Row) => AreaCode, expectAllStates: boolean): Latest<PercentileBin[]> {
  const latest = latestRows(rows);
  const bounds = latest.rows.filter(row => BOUND_VARIABLES.includes(textField(row, 'variable')));
  const incomeRows = bounds.map(row => ({
    area: areaOf(row),
    bound: `${textField(row, 'variable')} ${numberField(row, 'percentile')}`,
    income: nullableNumber(row, 'income'),
  }));
  const byArea = new Map([...groupByArea(incomeRows)].map(([area, group]) => [area, buildBins(area, group)] as const));
  if (expectAllStates) assertAllStatesPresent(id, latest.year, byArea);
  else if (!byArea.has('MY')) throw new Error(`${id} (${latest.year}) has no Malaysia bins`);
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
  assertAllStatesPresent(id, latest.year, byArea);
  byArea.set('MY', [...byArea.values()].reduce((sum, count) => sum + count, 0));
  return { id, year: latest.year, byArea };
}

/** Builds each area's percentage of households with internet access, from the latest year's overall figures. */
function buildInternet(id: string, rows: Row[]): Latest<number> {
  const latest = latestRows(rows.filter(row => textField(row, 'strata') === 'overall'));
  const byArea = areaValues(latest.rows, 'proportion');
  assertAllStatesPresent(id, latest.year, byArea);
  if (!byArea.has('MY')) throw new Error(`${id} (${latest.year}) has no Malaysia row`);
  return { id, year: latest.year, byArea };
}

/** Builds demographics from `population_state` (raw units in '000 -> * 1000 people). */
function buildDemographics(id: string, date: string, year: number, rows: Row[]): {
  latest: Latest<DemographicsStats>;
  popByArea: Map<AreaCode, number>;
  popByState: Map<StateCode, number>;
} {
  const src = sourceUrl(id);
  const byStateRows = new Map<StateCode, Row[]>();
  for (const row of rows) {
    const code = strictStateOf(row, id);
    const list = byStateRows.get(code);
    if (list) list.push(row);
    else byStateRows.set(code, [row]);
  }
  assertAllStatesPresent(id, date, byStateRows);

  const byArea = new Map<AreaCode, DemographicsStats>();
  const popByArea = new Map<AreaCode, number>();
  const popByState = new Map<StateCode, number>();

  let myTotalRaw = 0;
  let myYouthRaw = 0;
  let myWorkingRaw = 0;
  let mySeniorRaw = 0;
  let myFemaleRaw = 0;
  let myNonCitizenRaw = 0;

  for (const code of ALL_STATE_CODES) {
    const stateRows = byStateRows.get(code) ?? [];
    const pickExact = (age: string, sex: string, ethnicity: string): number => {
      const matches = stateRows.filter(
        r => textField(r, 'age') === age && textField(r, 'sex') === sex && textField(r, 'ethnicity') === ethnicity,
      );
      const match = matches[0];
      if (matches.length !== 1 || !match) {
        throw new Error(`${id} (${date}) ${code}: expected 1 row for (${age}, ${sex}, ${ethnicity}), found ${matches.length}`);
      }
      return numberField(match, 'population');
    };
    const sumBands = (bands: readonly string[]): number =>
      bands.reduce((sum, band) => sum + pickExact(band, 'overall_sex', 'overall_ethnicity'), 0);

    const totalRaw = pickExact('overall_age', 'overall_sex', 'overall_ethnicity');
    if (totalRaw <= 0) throw new Error(`${id} (${date}) ${code}: non-positive total population ${totalRaw}`);
    const youthRaw = sumBands(YOUTH_AGES);
    const workingRaw = sumBands(WORKING_AGES);
    const seniorRaw = sumBands(SENIOR_AGES);
    const femaleRaw = pickExact('overall_age', 'female', 'overall_ethnicity');
    const nonCitizenRaw = pickExact('overall_age', 'overall_sex', 'other_noncitizen');

    const totalPopulation = Math.round(totalRaw * 1000);
    byArea.set(code, {
      year,
      source: src,
      totalPopulation,
      youthSharePct: round1((youthRaw / totalRaw) * 100),
      workingAgeSharePct: round1((workingRaw / totalRaw) * 100),
      seniorSharePct: round1((seniorRaw / totalRaw) * 100),
      femaleSharePct: round1((femaleRaw / totalRaw) * 100),
      citizenSharePct: round1(((totalRaw - nonCitizenRaw) / totalRaw) * 100),
    });
    popByArea.set(code, totalPopulation);
    popByState.set(code, totalPopulation);

    myTotalRaw += totalRaw;
    myYouthRaw += youthRaw;
    myWorkingRaw += workingRaw;
    mySeniorRaw += seniorRaw;
    myFemaleRaw += femaleRaw;
    myNonCitizenRaw += nonCitizenRaw;
  }

  const myPopulation = Math.round(myTotalRaw * 1000);
  byArea.set('MY', {
    year,
    source: src,
    totalPopulation: myPopulation,
    youthSharePct: round1((myYouthRaw / myTotalRaw) * 100),
    workingAgeSharePct: round1((myWorkingRaw / myTotalRaw) * 100),
    seniorSharePct: round1((mySeniorRaw / myTotalRaw) * 100),
    femaleSharePct: round1((myFemaleRaw / myTotalRaw) * 100),
    citizenSharePct: round1(((myTotalRaw - myNonCitizenRaw) / myTotalRaw) * 100),
  });
  popByArea.set('MY', myPopulation);

  return { latest: { id, year, date, byArea }, popByArea, popByState };
}

/** Builds household income, expenditure, and Gini from `hies_state`, with population-weighted national stats. */
function buildIncomeStats(id: string, date: string, year: number, rows: Row[], popByState: ReadonlyMap<StateCode, number>): Latest<IncomeStats> {
  const src = sourceUrl(id);
  const byArea = new Map<AreaCode, IncomeStats>();
  const meanMap = new Map<StateCode, number>();
  const medianMap = new Map<StateCode, number>();
  const expMap = new Map<StateCode, number>();
  const giniMap = new Map<StateCode, number>();

  for (const row of rows) {
    const code = strictStateOf(row, id);
    if (byArea.has(code)) throw new Error(`${id} (${date}): duplicate row for ${code}`);
    const meanMonthlyRm = numberField(row, 'income_mean');
    const medianMonthlyRm = numberField(row, 'income_median');
    const expenditureMeanMonthlyRm = numberField(row, 'expenditure_mean');
    const gini = round3(numberField(row, 'gini'));
    byArea.set(code, { year, source: src, meanMonthlyRm, medianMonthlyRm, expenditureMeanMonthlyRm, gini });
    meanMap.set(code, meanMonthlyRm);
    medianMap.set(code, medianMonthlyRm);
    expMap.set(code, expenditureMeanMonthlyRm);
    giniMap.set(code, gini);
  }
  assertAllStatesPresent(id, date, byArea);

  byArea.set('MY', {
    year,
    source: src,
    meanMonthlyRm: Math.round(weightedStateAvg(meanMap, popByState, `${id}.mean`)),
    medianMonthlyRm: Math.round(weightedStateAvg(medianMap, popByState, `${id}.median`)),
    expenditureMeanMonthlyRm: Math.round(weightedStateAvg(expMap, popByState, `${id}.expenditure`)),
    gini: round3(weightedStateAvg(giniMap, popByState, `${id}.gini`)),
  });
  return { id, year, date, byArea };
}

/** Builds poverty rates from `hh_poverty_state`, with population-weighted national averages. */
function buildPovertyStats(id: string, date: string, year: number, rows: Row[], popByState: ReadonlyMap<StateCode, number>): Latest<PovertyStats> {
  const src = sourceUrl(id);
  const byArea = new Map<AreaCode, PovertyStats>();
  const absMap = new Map<StateCode, number>();
  const hardMap = new Map<StateCode, number>();
  const relMap = new Map<StateCode, number>();

  for (const row of rows) {
    const code = strictStateOf(row, id);
    if (byArea.has(code)) throw new Error(`${id} (${date}): duplicate row for ${code}`);
    const absolutePct = round1(numberField(row, 'poverty_absolute'));
    const hardcorePct = round2(numberField(row, 'poverty_hardcore'));
    const relativePct = round1(numberField(row, 'poverty_relative'));
    byArea.set(code, { year, source: src, absolutePct, hardcorePct, relativePct });
    absMap.set(code, absolutePct);
    hardMap.set(code, hardcorePct);
    relMap.set(code, relativePct);
  }
  assertAllStatesPresent(id, date, byArea);

  byArea.set('MY', {
    year,
    source: src,
    absolutePct: round1(weightedStateAvg(absMap, popByState, `${id}.absolute`)),
    hardcorePct: round2(weightedStateAvg(hardMap, popByState, `${id}.hardcore`)),
    relativePct: round1(weightedStateAvg(relMap, popByState, `${id}.relative`)),
  });
  return { id, year, date, byArea };
}

/** Builds latest-month CPI YoY inflation across 5 key divisions from `cpi_state_inflation`. */
function buildInflationStats(id: string, date: string, year: number, rows: Row[], popByState: ReadonlyMap<StateCode, number>): Latest<InflationStats> {
  const src = sourceUrl(id);
  const divisions = new Map<StateCode, Map<string, number>>();
  const needed = new Set(['overall', '01', '04', '06', '07']);

  for (const row of rows) {
    const code = strictStateOf(row, id);
    const division = textField(row, 'division');
    if (!needed.has(division)) continue;
    let stateDivs = divisions.get(code);
    if (!stateDivs) {
      stateDivs = new Map();
      divisions.set(code, stateDivs);
    }
    if (stateDivs.has(division)) throw new Error(`${id} (${date}): duplicate division "${division}" for ${code}`);
    stateDivs.set(division, round1(numberField(row, 'inflation_yoy')));
  }
  assertAllStatesPresent(id, date, divisions);

  const byArea = new Map<AreaCode, InflationStats>();
  const overallMap = new Map<StateCode, number>();
  const foodMap = new Map<StateCode, number>();
  const housingMap = new Map<StateCode, number>();
  const healthMap = new Map<StateCode, number>();
  const transportMap = new Map<StateCode, number>();

  for (const code of ALL_STATE_CODES) {
    const stateDivs = divisions.get(code)!;
    const pick = (div: string): number => {
      const value = stateDivs.get(div);
      if (value === undefined) throw new Error(`${id} (${date}) ${code}: missing division "${div}"`);
      return value;
    };
    const overallYoyPct = pick('overall');
    const foodYoyPct = pick('01');
    const housingYoyPct = pick('04');
    const healthYoyPct = pick('06');
    const transportYoyPct = pick('07');
    byArea.set(code, { year, date, source: src, overallYoyPct, foodYoyPct, housingYoyPct, healthYoyPct, transportYoyPct });
    overallMap.set(code, overallYoyPct);
    foodMap.set(code, foodYoyPct);
    housingMap.set(code, housingYoyPct);
    healthMap.set(code, healthYoyPct);
    transportMap.set(code, transportYoyPct);
  }

  byArea.set('MY', {
    year,
    date,
    source: src,
    overallYoyPct: round1(weightedStateAvg(overallMap, popByState, `${id}.overall`)),
    foodYoyPct: round1(weightedStateAvg(foodMap, popByState, `${id}.food`)),
    housingYoyPct: round1(weightedStateAvg(housingMap, popByState, `${id}.housing`)),
    healthYoyPct: round1(weightedStateAvg(healthMap, popByState, `${id}.health`)),
    transportYoyPct: round1(weightedStateAvg(transportMap, popByState, `${id}.transport`)),
  });
  return { id, year, date, byArea };
}

/** Builds labour force metrics from `lfs_state_sex` (headcounts in '000 -> * 1000 persons). */
function buildLabourStats(id: string, date: string, year: number, rows: Row[], popByState: ReadonlyMap<StateCode, number>): Latest<LabourStats> {
  const src = sourceUrl(id);
  const bothRows = new Map<StateCode, Row>();
  const femaleRows = new Map<StateCode, Row>();

  for (const row of rows) {
    const code = strictStateOf(row, id);
    const sex = textField(row, 'sex');
    if (sex === 'both') {
      if (bothRows.has(code)) throw new Error(`${id} (${date}): duplicate sex=both row for ${code}`);
      bothRows.set(code, row);
    } else if (sex === 'female') {
      if (femaleRows.has(code)) throw new Error(`${id} (${date}): duplicate sex=female row for ${code}`);
      femaleRows.set(code, row);
    }
  }
  assertAllStatesPresent(id, date, bothRows);
  assertAllStatesPresent(id, date, femaleRows);

  const byArea = new Map<AreaCode, LabourStats>();
  const femaleRateMap = new Map<StateCode, number>();
  let totalEmployed = 0;
  let totalUnemployed = 0;
  let totalOutside = 0;
  let femaleLfSum = 0;
  let femaleOutsideSum = 0;
  let haveFemaleCounts = true;

  for (const code of ALL_STATE_CODES) {
    const both = bothRows.get(code)!;
    const female = femaleRows.get(code)!;
    const employed = Math.round(numberField(both, 'lf_employed') * 1000);
    const unemployed = Math.round(numberField(both, 'lf_unemployed') * 1000);
    const outsideLabourForce = Math.round(numberField(both, 'lf_outside') * 1000);
    const participationRatePct = round1(numberField(both, 'p_rate'));
    const unemploymentRatePct = round1(numberField(both, 'u_rate'));
    const femaleParticipationRatePct = round1(numberField(female, 'p_rate'));

    byArea.set(code, {
      year,
      source: src,
      participationRatePct,
      unemploymentRatePct,
      employed,
      unemployed,
      outsideLabourForce,
      femaleParticipationRatePct,
    });
    femaleRateMap.set(code, femaleParticipationRatePct);
    totalEmployed += employed;
    totalUnemployed += unemployed;
    totalOutside += outsideLabourForce;

    const fLf = nullableNumber(female, 'lf');
    const fOut = nullableNumber(female, 'lf_outside');
    if (fLf !== null && fOut !== null) {
      femaleLfSum += fLf;
      femaleOutsideSum += fOut;
    } else {
      haveFemaleCounts = false;
    }
  }

  const totalLf = totalEmployed + totalUnemployed;
  byArea.set('MY', {
    year,
    source: src,
    participationRatePct: round1((totalLf / (totalLf + totalOutside)) * 100),
    unemploymentRatePct: round1((totalUnemployed / totalLf) * 100),
    employed: totalEmployed,
    unemployed: totalUnemployed,
    outsideLabourForce: totalOutside,
    femaleParticipationRatePct: haveFemaleCounts && femaleLfSum + femaleOutsideSum > 0
      ? round1((femaleLfSum / (femaleLfSum + femaleOutsideSum)) * 100)
      : round1(weightedStateAvg(femaleRateMap, popByState, `${id}.femaleParticipation`)),
  });
  return { id, year, date, byArea };
}

/** Builds school completion rates (`sex === 'both'`) from `completion_school_state`. */
function buildEducationStats(id: string, date: string, year: number, rows: Row[], popByState: ReadonlyMap<StateCode, number>): Latest<EducationStats> {
  const src = sourceUrl(id);
  const stagesByArea = new Map<AreaCode, Map<string, number>>();
  const needed = new Set(['primary', 'secondary_lower', 'secondary_upper']);

  for (const row of rows) {
    if (textField(row, 'sex') !== 'both') continue;
    const stage = textField(row, 'stage');
    if (!needed.has(stage)) continue;
    const area = stateOf(row);
    let stages = stagesByArea.get(area);
    if (!stages) {
      stages = new Map();
      stagesByArea.set(area, stages);
    }
    if (stages.has(stage)) throw new Error(`${id} (${date}): duplicate stage "${stage}" for ${area}`);
    stages.set(stage, round1(numberField(row, 'completion')));
  }
  assertAllStatesPresent(id, date, stagesByArea);

  const byArea = new Map<AreaCode, EducationStats>();
  const primaryMap = new Map<StateCode, number>();
  const lowerMap = new Map<StateCode, number>();
  const upperMap = new Map<StateCode, number>();

  const toStats = (area: AreaCode): EducationStats => {
    const stages = stagesByArea.get(area)!;
    const pick = (stage: string): number => {
      const value = stages.get(stage);
      if (value === undefined) throw new Error(`${id} (${date}) ${area}: missing stage "${stage}"`);
      return value;
    };
    return {
      year,
      source: src,
      primaryCompletionPct: pick('primary'),
      lowerSecondaryCompletionPct: pick('secondary_lower'),
      upperSecondaryCompletionPct: pick('secondary_upper'),
    };
  };

  for (const code of ALL_STATE_CODES) {
    const stats = toStats(code);
    byArea.set(code, stats);
    primaryMap.set(code, stats.primaryCompletionPct);
    lowerMap.set(code, stats.lowerSecondaryCompletionPct);
    upperMap.set(code, stats.upperSecondaryCompletionPct);
  }

  if (stagesByArea.has('MY')) {
    byArea.set('MY', toStats('MY'));
  } else {
    byArea.set('MY', {
      year,
      source: src,
      primaryCompletionPct: round1(weightedStateAvg(primaryMap, popByState, `${id}.primary`)),
      lowerSecondaryCompletionPct: round1(weightedStateAvg(lowerMap, popByState, `${id}.lowerSecondary`)),
      upperSecondaryCompletionPct: round1(weightedStateAvg(upperMap, popByState, `${id}.upperSecondary`)),
    });
  }
  return { id, year, date, byArea };
}

/** Builds hospital bed capacity from `hospital_beds`, handling 'All' (Malaysia) vs 'All Districts' (states). */
function buildHospitalBedsStats(id: string, date: string, year: number, rows: Row[], popByArea: ReadonlyMap<AreaCode, number>): Latest<HealthcareBedsStats> {
  const src = sourceUrl(id);
  const byArea = new Map<AreaCode, HealthcareBedsStats>();

  for (const row of rows) {
    if (textField(row, 'type') !== 'all') continue;
    const district = textField(row, 'district');
    if (district !== 'All' && district !== 'All Districts') continue;
    const area = stateOf(row);
    if (byArea.has(area)) throw new Error(`${id} (${date}): duplicate summary row for ${area}`);
    const totalBeds = Math.round(numberField(row, 'beds'));
    const pop = popByArea.get(area);
    if (!pop || pop <= 0) throw new Error(`${id} (${date}): missing population for ${area}`);
    byArea.set(area, {
      year,
      source: src,
      totalBeds,
      bedsPer10kPop: round1((totalBeds / pop) * 10_000),
    });
  }
  assertAllStatesPresent(id, date, byArea);
  if (!byArea.has('MY')) throw new Error(`${id} (${date}): missing Malaysia summary row (district="All")`);
  return { id, year, date, byArea };
}

/** Builds healthcare staff counts and per-10k density from `healthcare_staff`. */
function buildHealthcareStaffStats(id: string, date: string, year: number, rows: Row[], popByArea: ReadonlyMap<AreaCode, number>): Latest<HealthcareStaffStats> {
  const src = sourceUrl(id);
  const byType = new Map<AreaCode, Map<string, number>>();
  const needed = new Set(['all', 'doctor', 'nurse']);

  for (const row of rows) {
    const type = textField(row, 'type');
    if (!needed.has(type)) continue;
    const area = stateOf(row);
    let types = byType.get(area);
    if (!types) {
      types = new Map();
      byType.set(area, types);
    }
    if (types.has(type)) throw new Error(`${id} (${date}): duplicate type "${type}" for ${area}`);
    types.set(type, Math.round(numberField(row, 'staff')));
  }
  assertAllStatesPresent(id, date, byType);
  if (!byType.has('MY')) throw new Error(`${id} (${date}): missing Malaysia row`);

  const byArea = new Map<AreaCode, HealthcareStaffStats>();
  for (const area of [...ALL_STATE_CODES, 'MY'] as const) {
    const types = byType.get(area)!;
    const pick = (type: string): number => {
      const value = types.get(type);
      if (value === undefined) throw new Error(`${id} (${date}) ${area}: missing staff type "${type}"`);
      return value;
    };
    const totalStaff = pick('all');
    const doctors = pick('doctor');
    const nurses = pick('nurse');
    const pop = popByArea.get(area);
    if (!pop || pop <= 0) throw new Error(`${id} (${date}): missing population for ${area}`);
    byArea.set(area, {
      year,
      source: src,
      totalStaff,
      doctors,
      nurses,
      staffPer10kPop: round1((totalStaff / pop) * 10_000),
    });
  }
  return { id, year, date, byArea };
}

/** Builds real GDP and sector composition from `gdp_state_real_supply` (`series === 'abs'`), skipping 'Supra'. */
function buildEconomyStats(id: string, date: string, year: number, rows: Row[]): Latest<EconomyStats> {
  const src = sourceUrl(id);
  const sectorsByState = new Map<StateCode, Map<string, number>>();
  const needed = new Set(['p0', 'p1', 'p2', 'p3', 'p4', 'p5']);

  for (const row of rows) {
    const stateName = textField(row, 'state');
    if (SKIP_STATE_NAMES.has(stateName)) continue;
    if (textField(row, 'series') !== 'abs') continue;
    const sector = textField(row, 'sector');
    if (!needed.has(sector)) continue;
    const code = strictStateOf(row, id);
    let sectors = sectorsByState.get(code);
    if (!sectors) {
      sectors = new Map();
      sectorsByState.set(code, sectors);
    }
    if (sectors.has(sector)) throw new Error(`${id} (${date}): duplicate sector "${sector}" for ${code}`);
    sectors.set(sector, numberField(row, 'value'));
  }
  assertAllStatesPresent(id, date, sectorsByState);

  const byArea = new Map<AreaCode, EconomyStats>();
  const mySectors = { p0: 0, p1: 0, p2: 0, p3: 0, p4: 0, p5: 0 };

  const toEconomy = (p0: number, p1: number, p2: number, p3: number, p4: number, p5: number): EconomyStats => ({
    year,
    source: src,
    realGdpRmMillion: round1(p0),
    servicesPct: round1((p5 / p0) * 100),
    manufacturingPct: round1((p3 / p0) * 100),
    agriculturePct: round1((p1 / p0) * 100),
    constructionPct: round1((p4 / p0) * 100),
    miningPct: round1((p2 / p0) * 100),
  });

  for (const code of ALL_STATE_CODES) {
    const sectors = sectorsByState.get(code)!;
    const pick = (sector: string): number => {
      const value = sectors.get(sector);
      if (value === undefined) throw new Error(`${id} (${date}) ${code}: missing sector "${sector}"`);
      return value;
    };
    const p0 = pick('p0');
    if (p0 <= 0) throw new Error(`${id} (${date}) ${code}: non-positive total real GDP ${p0}`);
    const p1 = pick('p1');
    const p2 = pick('p2');
    const p3 = pick('p3');
    const p4 = pick('p4');
    const p5 = pick('p5');
    byArea.set(code, toEconomy(p0, p1, p2, p3, p4, p5));
    mySectors.p0 += p0;
    mySectors.p1 += p1;
    mySectors.p2 += p2;
    mySectors.p3 += p3;
    mySectors.p4 += p4;
    mySectors.p5 += p5;
  }

  byArea.set('MY', toEconomy(mySectors.p0, mySectors.p1, mySectors.p2, mySectors.p3, mySectors.p4, mySectors.p5));
  return { id, year, date, byArea };
}

/** Finds one area's entry in a dataset's latest year, or stops the build. */
function entryFor<T>(latest: Latest<T>, area: AreaCode): T {
  const entry = latest.byArea.get(area);
  if (entry === undefined) throw new Error(`${latest.id} (${latest.date ?? latest.year}) has nothing for ${area}`);
  return entry;
}

/** Builds all domain stats for one area (state or 'MY'). */
function buildDomains(area: AreaCode, domains: DomainInputs): StateDomains {
  return {
    income: entryFor(domains.income, area),
    poverty: entryFor(domains.poverty, area),
    inflation: entryFor(domains.inflation, area),
    demographics: entryFor(domains.demographics, area),
    labour: entryFor(domains.labour, area),
    education: entryFor(domains.education, area),
    hospitalBeds: entryFor(domains.hospitalBeds, area),
    healthcareStaff: entryFor(domains.healthcareStaff, area),
    economy: entryFor(domains.economy, area),
  };
}

/** Builds the figures a state and the nation share, citing core datasets for backwards-compatible source lookup. */
function buildArea(area: AreaCode, inputs: Inputs): AreaFigures {
  const { incomes, households, internet, domains } = inputs;
  return {
    incomeYear: incomes.year,
    incomePercentiles: entryFor(incomes, area),
    households: { year: households.year, count: entryFor(households, area) },
    internetAccessPct: { year: internet.year, value: entryFor(internet, area) },
    sources: [incomes, households, internet].map(latest => `${CATALOGUE}${latest.id} (${latest.year})`),
    domains: buildDomains(area, domains),
  };
}

/** Builds one state's data from its DOSM name and code. */
function buildState(name: string, code: StateCode, inputs: Inputs): StateData {
  return { code, name, region: EAST.includes(code) ? 'east' : 'west', ...buildArea(code, inputs) };
}

/** Builds the national figures: Malaysia's own income percentiles, totals, and national domain rollups. */
function buildNational(inputs: Inputs): NationalData {
  return { code: 'MY', name: NATIONAL_NAME, ...buildArea('MY', inputs) };
}

/** Writes the pack as pretty JSON, creating the folder if needed. */
async function writePack(pack: DataPack): Promise<number> {
  await mkdir(new URL('.', OUT_FILE), { recursive: true });
  const serialized = `${JSON.stringify(pack, null, 2)}\n`;
  await writeFile(OUT_FILE, serialized, 'utf8');
  return Buffer.byteLength(serialized, 'utf8');
}

/** Prints what was written, dataset coverage/years, and the Appendix A sanity check. */
function printSummary(pack: DataPack, byteSize: number): void {
  const sarawak = pack.states.find(state => state.code === 'SWK');
  const sarawakBins = sarawak?.incomePercentiles ?? [];
  const { national } = pack;
  const d = national.domains;
  console.log(`Wrote ${fileURLToPath(OUT_FILE)}: ${pack.states.length} states + national (${byteSize} bytes)`);
  console.log(
    `Core years: income ${national.incomeYear}, households ${national.households?.year}, internet ${national.internetAccessPct?.year}`,
  );
  console.log(
    `Domain years: income ${d?.income?.year}, poverty ${d?.poverty?.year}, inflation ${d?.inflation?.date}, ` +
    `demographics ${d?.demographics?.year}, labour ${d?.labour?.year}, education ${d?.education?.year}, ` +
    `hospitalBeds ${d?.hospitalBeds?.year}, healthcareStaff ${d?.healthcareStaff?.year}, economy ${d?.economy?.year}`,
  );
  console.log('Sarawak p40, p41:', sarawakBins[39], sarawakBins[40]);
  console.log(`Sarawak < RM${CHECK_LIMIT}:`, estimateShareBelow(sarawakBins, CHECK_LIMIT, '<'));
  console.log(`Malaysia < RM${CHECK_LIMIT}:`, estimateShareBelow(national.incomePercentiles, CHECK_LIMIT, '<'));
  console.log(`Sarawak pop: ${sarawak?.domains?.demographics?.totalPopulation}, Malaysia pop: ${d?.demographics?.totalPopulation}`);
}

/** Fetches all 13 datasets sequentially to stay gentle on api.data.gov.my, builds and validates the pack, and writes it. */
async function main(): Promise<void> {
  const stateIncomes = buildIncomes('hies_state_percentile', await fetchRows('hies_state_percentile'), stateOf, true);
  const nationalIncomes = buildIncomes('hies_malaysia_percentile', await fetchRows('hies_malaysia_percentile'), () => 'MY', false);
  const households = buildHouseholds('hh_profile_state', await fetchRows('hh_profile_state'));
  const internet = buildInternet('hh_access_internet', await fetchRows('hh_access_internet'));

  const popRaw = await fetchLatestDateRows('population_state');
  const { latest: demographics, popByArea, popByState } = buildDemographics('population_state', popRaw.date, popRaw.year, popRaw.rows);

  const incomeRaw = await fetchLatestDateRows('hies_state');
  const income = buildIncomeStats('hies_state', incomeRaw.date, incomeRaw.year, incomeRaw.rows, popByState);

  const povertyRaw = await fetchLatestDateRows('hh_poverty_state');
  const poverty = buildPovertyStats('hh_poverty_state', povertyRaw.date, povertyRaw.year, povertyRaw.rows, popByState);

  const inflationRaw = await fetchLatestDateRows('cpi_state_inflation');
  const inflation = buildInflationStats('cpi_state_inflation', inflationRaw.date, inflationRaw.year, inflationRaw.rows, popByState);

  const labourRaw = await fetchLatestDateRows('lfs_state_sex');
  const labour = buildLabourStats('lfs_state_sex', labourRaw.date, labourRaw.year, labourRaw.rows, popByState);

  const educationRaw = await fetchLatestDateRows('completion_school_state');
  const education = buildEducationStats('completion_school_state', educationRaw.date, educationRaw.year, educationRaw.rows, popByState);

  const bedsRaw = await fetchLatestDateRows('hospital_beds');
  const hospitalBeds = buildHospitalBedsStats('hospital_beds', bedsRaw.date, bedsRaw.year, bedsRaw.rows, popByArea);

  const staffRaw = await fetchLatestDateRows('healthcare_staff');
  const healthcareStaff = buildHealthcareStaffStats('healthcare_staff', staffRaw.date, staffRaw.year, staffRaw.rows, popByArea);

  const economyRaw = await fetchLatestDateRows('gdp_state_real_supply');
  const economy = buildEconomyStats('gdp_state_real_supply', economyRaw.date, economyRaw.year, economyRaw.rows);

  const domains: DomainInputs = {
    income, poverty, inflation, demographics, labour, education, hospitalBeds, healthcareStaff, economy,
  };

  const pack = DataPackSchema.parse({
    builtAt: new Date().toISOString(),
    national: buildNational({ incomes: nationalIncomes, households, internet, domains }),
    states: [...STATE_CODES].map(([name, code]) => buildState(name, code, { incomes: stateIncomes, households, internet, domains })),
  });
  const byteSize = await writePack(pack);
  printSummary(pack, byteSize);
}

main().catch((error: unknown) => {
  console.error('Data pack build failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
