import {
  DEFAULT_MICROSIM_COUNT, generateStratifiedCitizens,
  type Citizen, type CitizenStateContext, type DataPack, type EmploymentStatus, type FactKey, type HouseholdType, type StateCode,
} from '@civic/core';

// The data behind How it works, page 01. Everything here is read from the committed OpenDOSM data pack
// (apps/api/data/datapack-my.json) or produced from it by @civic/core's own generator, so the page shows the same
// synthetic population the microsimulation uses: DEFAULT_MICROSIM_COUNT profiles, allocated across the 16 states by
// household count, each income drawn inside its state's 100 percentile bands. Nothing is fetched from the API.

/** The seed the showcase population is drawn with. The same seed always draws the same profiles. */
export const SHOWCASE_SEED = 'how-it-works';

export type DomainKey =
  | 'income' | 'poverty' | 'population' | 'employment' | 'digital' | 'households'
  | 'education' | 'healthcare' | 'inflation' | 'economy';

/** A subset of profiles a sampled domain shaped, lit in the population field. */
export type Highlight = 'poverty' | 'senior' | 'unemployed' | 'offline';
/** A guide drawn over the population field to show how a domain places profiles. */
export type Guide = 'percentile' | 'states';

export interface DomainSpec {
  key: DomainKey;
  label: string;
  /** OpenDOSM catalogue ids, as named in the data pack's sources. */
  datasets: readonly string[];
  /** Sampled: it sets an attribute of every profile. Context: it describes the state, never the household. */
  role: 'sampled' | 'context';
  /** What @civic/core's generator does with it (stratifiedCitizens.ts). */
  purpose: string;
  highlight?: Highlight;
  guide?: Guide;
}

// The 13 datasets of scripts/buildDataPack.ts, grouped into the ten domains the page names, in the page's reading order:
// two columns of five. Six set attributes of each profile; four add state context (buildStateContext), which the page
// keeps apart from the household. Each purpose restates what stratifiedCitizens.ts does with the domain.
export const DOMAINS: readonly DomainSpec[] = [
  { key: 'income', label: 'Income', datasets: ['hies_state_percentile', 'hies_malaysia_percentile', 'hies_state'], role: 'sampled', guide: 'percentile', purpose: 'Draws incomes within each state’s 100 percentile bands.' },
  { key: 'poverty', label: 'Poverty', datasets: ['hh_poverty_state'], role: 'sampled', highlight: 'poverty', purpose: 'Flags poverty in each state’s lowest income percentiles.' },
  { key: 'population', label: 'Population', datasets: ['population_state'], role: 'sampled', highlight: 'senior', purpose: 'Draws age, sex and citizenship in each state’s shares.' },
  { key: 'employment', label: 'Employment', datasets: ['lfs_state_sex'], role: 'sampled', highlight: 'unemployed', purpose: 'Draws work status from labour force rates by sex.' },
  { key: 'digital', label: 'Digital access', datasets: ['hh_access_internet'], role: 'sampled', highlight: 'offline', purpose: 'Keeps each state’s offline share, most at-risk first.' },
  { key: 'education', label: 'Education', datasets: ['completion_school_state'], role: 'context', purpose: 'Adds upper secondary completion as state context.' },
  { key: 'healthcare', label: 'Healthcare', datasets: ['hospital_beds', 'healthcare_staff'], role: 'context', purpose: 'Adds beds and health staff per 10,000 as context.' },
  { key: 'inflation', label: 'Inflation', datasets: ['cpi_state_inflation'], role: 'context', purpose: 'Adds overall and food inflation as state context.' },
  { key: 'economy', label: 'Economy', datasets: ['gdp_state_real_supply'], role: 'context', purpose: 'Adds the largest economic sector as state context.' },
  { key: 'households', label: 'Households', datasets: ['hh_profile_state'], role: 'sampled', guide: 'states', purpose: 'Allocates and weights profiles by household count.' },
];

// One bit per trait in ShowcasePopulation.traits.
export const TRAIT = { female: 1, citizen: 2, offline: 4, poverty: 8, hardcore: 16, senior: 32, unemployed: 64 } as const;
export const HIGHLIGHT_BIT: Record<Highlight, number> = {
  poverty: TRAIT.poverty, senior: TRAIT.senior, unemployed: TRAIT.unemployed, offline: TRAIT.offline,
};

export const EMPLOYMENT: readonly EmploymentStatus[] = ['employed', 'unemployed', 'outside_labour_force'];
export const HOUSEHOLD: readonly HouseholdType[] = ['married', 'single_parent', 'widowed', 'divorced', 'single'];

/** One state's block of the population: profiles start..start+sample-1, all drawn from the same state figures. */
export interface StateSlice {
  code: StateCode;
  /** hh_profile_state's household count, which sets the allocation and the weight. */
  households: number;
  sample: number;
  start: number;
  context: CitizenStateContext;
  /** Whether each attribute came from the data or was assumed, as the generator tags it. */
  provenance: Record<string, 'data' | 'assumed'>;
}

/** The synthetic population in columns, so 10,000 profiles cross from the worker as a few typed arrays. */
export interface ShowcasePopulation {
  count: number;
  /** Households across the 16 states, which the profiles stand for together. */
  households: number;
  datasets: { id: string; year: number }[];
  states: StateSlice[];
  stateIndex: Uint8Array;
  percentile: Uint8Array;
  age: Uint8Array;
  income: Uint32Array;
  traits: Uint8Array;
  employment: Uint8Array;
  household: Uint8Array;
  children: Uint8Array;
  totals: Record<Highlight, number>;
  /** Ten representative profiles, one per income decile, each from a different state. */
  representatives: number[];
}

// The representatives' states, one per decile: east and west, urban and rural, in no order of income.
const REPRESENTATIVE_STATES: readonly StateCode[] = ['SBH', 'PRK', 'SGR', 'KTN', 'JHR', 'SWK', 'PNG', 'KDH', 'KUL', 'PHG'];
const CATALOGUE_ID = /data-catalogue\/([a-z0-9_]+)(?: \((\d{4})\))?$/;

/** The distinct OpenDOSM datasets the pack was built from, each with its latest year. */
export function datasetsOf(pack: DataPack): { id: string; year: number }[] {
  const years = new Map<string, number>();
  const add = (source: string, year?: number) => {
    const match = CATALOGUE_ID.exec(source);
    const id = match?.[1];
    const found = year ?? Number(match?.[2]);
    if (id && Number.isFinite(found)) years.set(id, Math.max(years.get(id) ?? 0, found));
  };
  for (const area of [pack.national, ...pack.states]) {
    for (const source of area.sources) add(source);
    for (const block of Object.values(area.domains ?? {})) if (block) add(block.source, block.year);
  }
  return [...years].map(([id, year]) => ({ id, year })).sort((a, b) => a.id.localeCompare(b.id));
}

function factOf(citizen: Citizen, key: FactKey) {
  return citizen.facts.find((fact) => fact.key === key)?.value;
}

/** Draws the showcase population with the microsimulation's own generator and packs it into columns. */
export function buildShowcasePopulation(pack: DataPack, count = DEFAULT_MICROSIM_COUNT): ShowcasePopulation {
  const codes = pack.states.map((state) => state.code);
  const citizens = generateStratifiedCitizens({ dataPack: pack, states: codes, seed: SHOWCASE_SEED, version: 1, count });
  const n = citizens.length;
  const position = new Map(codes.map((code, index) => [code, index]));
  const columns = {
    stateIndex: new Uint8Array(n), percentile: new Uint8Array(n), age: new Uint8Array(n), income: new Uint32Array(n),
    traits: new Uint8Array(n), employment: new Uint8Array(n), household: new Uint8Array(n), children: new Uint8Array(n),
  };
  const totals: Record<Highlight, number> = { poverty: 0, senior: 0, unemployed: 0, offline: 0 };
  const slices = new Map<StateCode, StateSlice>();

  citizens.forEach((citizen, index) => {
    const profile = citizen.profile!;
    const code = factOf(citizen, 'state') as StateCode;
    const traits = (profile.sex === 'female' ? TRAIT.female : 0)
      | (profile.citizenship === 'citizen' ? TRAIT.citizen : 0)
      | (profile.hasInternet ? 0 : TRAIT.offline)
      | (profile.povertyStatus === 'none' ? 0 : TRAIT.poverty)
      | (profile.povertyStatus === 'hardcore' ? TRAIT.hardcore : 0)
      | (profile.ageBand === 'senior' ? TRAIT.senior : 0)
      | (profile.employmentStatus === 'unemployed' ? TRAIT.unemployed : 0);
    columns.stateIndex[index] = position.get(code) ?? 0;
    columns.percentile[index] = profile.incomePercentile;
    columns.age[index] = Number(factOf(citizen, 'age'));
    columns.income[index] = Number(factOf(citizen, 'householdIncome'));
    columns.traits[index] = traits;
    columns.employment[index] = EMPLOYMENT.indexOf(profile.employmentStatus);
    columns.household[index] = HOUSEHOLD.indexOf(factOf(citizen, 'householdType') as HouseholdType);
    columns.children[index] = Number(factOf(citizen, 'eligibleChildren'));
    for (const key of Object.keys(totals) as Highlight[]) if (traits & HIGHLIGHT_BIT[key]) totals[key] += 1;

    const slice = slices.get(code);
    if (slice) slice.sample += 1;
    else {
      const state = pack.states.find((item) => item.code === code)!;
      slices.set(code, {
        code, households: state.households?.count ?? 0, sample: 1, start: index,
        context: profile.stateContext ?? {}, provenance: profile.provenance ?? {},
      });
    }
  });

  const states = codes.flatMap((code) => slices.get(code) ?? []);
  const representatives = REPRESENTATIVE_STATES.map((code, decile) => {
    const slice = states.find((state) => state.code === code)!;
    const target = decile * 10 + 5;
    let best = slice.start;
    for (let index = slice.start; index < slice.start + slice.sample; index += 1) {
      if (Math.abs(columns.percentile[index]! - target) < Math.abs(columns.percentile[best]! - target)) best = index;
    }
    return best;
  });

  return {
    count: n,
    households: states.reduce((sum, state) => sum + state.households, 0),
    datasets: datasetsOf(pack),
    states,
    ...columns,
    totals,
    representatives,
  };
}

/** The buffers to hand over with postMessage, so the columns move to the page instead of being copied. */
export function transferablesOf(population: ShowcasePopulation): ArrayBuffer[] {
  const { stateIndex, percentile, age, income, traits, employment, household, children } = population;
  return [stateIndex, percentile, age, income, traits, employment, household, children].map((column) => column.buffer as ArrayBuffer);
}

/** The id the generator gave a profile: CZ- and its 1-based position, padded to four digits. */
export function profileId(index: number): string {
  return `CZ-${String(index + 1).padStart(4, '0')}`;
}

/** The state block a profile belongs to. */
export function sliceOf(population: ShowcasePopulation, index: number): StateSlice {
  return population.states[population.stateIndex[index]!]!;
}
