import {
  POLICY_DOMAINS,
  estimateHouseholds,
  estimateShareBelow,
  type DataPack,
  type IncomeLimit,
  type PolicyDomain,
  type StateCode,
  type StateData,
} from '@civic/core';
import { profileWords } from '@constants/copy';
import { allPlaces } from './placeGroups';

// The population profile of the chosen places, built from the DOSM data pack alone: every figure is a value in the
// pack, or a sum or weighted average of them, and a figure the pack lacks is left out rather than guessed. With all 16
// places chosen it reads DOSM's own national figures. With several, counts are added, shares are weighted by the
// households or people they describe, the unemployment and participation rates are worked out again from the labour
// force totals, and medians and price changes, which can't be combined honestly, show their range across the places.
// The figures that matter most for the policy's detected domains come first; the rest wait behind "View all".

/** The parts of a place (or the nation) the profile reads. */
type Area = Pick<StateData, 'households' | 'internetAccessPct' | 'incomePercentiles' | 'incomeYear' | 'sources' | 'domains'>;

type Format = 'count' | 'rm' | 'pct' | 'decimal' | 'gini' | 'rmMillion';
/** How several places' values become one: added, weighted by households, people or GDP, or shown as a range. */
type Combine = 'sum' | 'households' | 'people' | 'gdp' | 'range';

interface Reading { value: number; year: number; source: string }

interface Metric {
  key: string;
  domain: PolicyDomain;
  format: Format;
  combine: Combine;
  read: (area: Area) => Reading | null;
  /** Works the figure out again from the places' totals, in place of `combine`, when that is exact. */
  recompute?: (areas: readonly Area[]) => number | null;
}

/** One figure of the profile, ready to show. */
export interface ProfileFigure {
  key: string;
  label: string;
  value: string;
  /** How several places were combined, such as "Weighted by households"; absent for one place or the nation. */
  method?: string;
  /** A second line, such as the household count behind a share. */
  detail?: string;
  year: number | null;
  domain: PolicyDomain;
}

export interface ProfileGroup {
  domain: PolicyDomain;
  label: string;
  figures: ProfileFigure[];
}

export interface ProfileSource {
  name: string;
  url: string;
  year: number;
}

export interface PopulationProfile {
  /** True when every place is chosen, so the figures are DOSM's national ones. */
  national: boolean;
  places: StateCode[];
  /** The policy's detected domains that put figures first, beyond the two every policy gets. */
  focus: PolicyDomain[];
  priority: ProfileFigure[];
  more: ProfileGroup[];
  sources: ProfileSource[];
  years: { from: number; to: number } | null;
}

export interface ProfileInput {
  pack: DataPack;
  selected: readonly StateCode[];
  /** The policy's relevant domains, from @civic/core's selectRelevantDomains. */
  domains: readonly PolicyDomain[];
  incomeLimit: IncomeLimit | null;
}

const HOUSEHOLDS_SOURCE = 'https://open.dosm.gov.my/data-catalogue/hh_profile_state';
const INTERNET_SOURCE = 'https://open.dosm.gov.my/data-catalogue/hh_access_internet';
const INCOME_SHARE_KEY = 'income_limit_share';

const METRICS: readonly Metric[] = [
  // Demographics
  { key: 'total_population', domain: 'demographics', format: 'count', combine: 'sum', read: (a) => block(a.domains?.demographics, (d) => d.totalPopulation) },
  { key: 'households', domain: 'demographics', format: 'count', combine: 'sum', read: (a) => (a.households ? { value: a.households.count, year: a.households.year, source: HOUSEHOLDS_SOURCE } : null) },
  { key: 'youth_share', domain: 'demographics', format: 'pct', combine: 'people', read: (a) => block(a.domains?.demographics, (d) => d.youthSharePct) },
  { key: 'working_age_share', domain: 'demographics', format: 'pct', combine: 'people', read: (a) => block(a.domains?.demographics, (d) => d.workingAgeSharePct) },
  { key: 'senior_share', domain: 'demographics', format: 'pct', combine: 'people', read: (a) => block(a.domains?.demographics, (d) => d.seniorSharePct) },
  { key: 'female_share', domain: 'demographics', format: 'pct', combine: 'people', read: (a) => block(a.domains?.demographics, (d) => d.femaleSharePct) },
  { key: 'citizen_share', domain: 'demographics', format: 'pct', combine: 'people', read: (a) => block(a.domains?.demographics, (d) => d.citizenSharePct) },
  // Income and poverty
  { key: 'income_median', domain: 'income_poverty', format: 'rm', combine: 'range', read: (a) => block(a.domains?.income, (d) => d.medianMonthlyRm) },
  { key: 'income_mean', domain: 'income_poverty', format: 'rm', combine: 'households', read: (a) => block(a.domains?.income, (d) => d.meanMonthlyRm) },
  { key: 'expenditure_mean', domain: 'income_poverty', format: 'rm', combine: 'households', read: (a) => block(a.domains?.income, (d) => d.expenditureMeanMonthlyRm) },
  { key: 'gini', domain: 'income_poverty', format: 'gini', combine: 'range', read: (a) => block(a.domains?.income, (d) => d.gini) },
  { key: 'poverty_absolute', domain: 'income_poverty', format: 'pct', combine: 'households', read: (a) => block(a.domains?.poverty, (d) => d.absolutePct) },
  { key: 'poverty_hardcore', domain: 'income_poverty', format: 'pct', combine: 'households', read: (a) => block(a.domains?.poverty, (d) => d.hardcorePct) },
  { key: 'poverty_relative', domain: 'income_poverty', format: 'pct', combine: 'households', read: (a) => block(a.domains?.poverty, (d) => d.relativePct) },
  // Digital
  { key: 'internet_access', domain: 'digital', format: 'pct', combine: 'households', read: (a) => (a.internetAccessPct ? { value: a.internetAccessPct.value, year: a.internetAccessPct.year, source: INTERNET_SOURCE } : null) },
  // Labour
  {
    key: 'unemployment_rate', domain: 'labour', format: 'pct', combine: 'people',
    read: (a) => block(a.domains?.labour, (d) => d.unemploymentRatePct),
    recompute: (areas) => ratio(areas, (l) => l.unemployed, (l) => l.employed + l.unemployed),
  },
  {
    key: 'labour_participation', domain: 'labour', format: 'pct', combine: 'people',
    read: (a) => block(a.domains?.labour, (d) => d.participationRatePct),
    recompute: (areas) => ratio(areas, (l) => l.employed + l.unemployed, (l) => l.employed + l.unemployed + l.outsideLabourForce),
  },
  { key: 'female_participation', domain: 'labour', format: 'pct', combine: 'people', read: (a) => block(a.domains?.labour, (d) => d.femaleParticipationRatePct) },
  { key: 'employed_persons', domain: 'labour', format: 'count', combine: 'sum', read: (a) => block(a.domains?.labour, (d) => d.employed) },
  { key: 'unemployed_persons', domain: 'labour', format: 'count', combine: 'sum', read: (a) => block(a.domains?.labour, (d) => d.unemployed) },
  // Cost of living
  { key: 'cpi_overall_yoy', domain: 'inflation', format: 'pct', combine: 'range', read: (a) => block(a.domains?.inflation, (d) => d.overallYoyPct) },
  { key: 'cpi_food_yoy', domain: 'inflation', format: 'pct', combine: 'range', read: (a) => block(a.domains?.inflation, (d) => d.foodYoyPct) },
  { key: 'cpi_transport_yoy', domain: 'inflation', format: 'pct', combine: 'range', read: (a) => block(a.domains?.inflation, (d) => d.transportYoyPct) },
  { key: 'cpi_housing_yoy', domain: 'inflation', format: 'pct', combine: 'range', read: (a) => block(a.domains?.inflation, (d) => d.housingYoyPct) },
  { key: 'cpi_health_yoy', domain: 'inflation', format: 'pct', combine: 'range', read: (a) => block(a.domains?.inflation, (d) => d.healthYoyPct) },
  // Education
  { key: 'primary_completion', domain: 'education', format: 'pct', combine: 'people', read: (a) => block(a.domains?.education, (d) => d.primaryCompletionPct) },
  { key: 'lower_secondary_completion', domain: 'education', format: 'pct', combine: 'people', read: (a) => block(a.domains?.education, (d) => d.lowerSecondaryCompletionPct) },
  { key: 'upper_secondary_completion', domain: 'education', format: 'pct', combine: 'people', read: (a) => block(a.domains?.education, (d) => d.upperSecondaryCompletionPct) },
  // Healthcare
  { key: 'hospital_beds_per_10k', domain: 'healthcare', format: 'decimal', combine: 'people', read: (a) => block(a.domains?.hospitalBeds, (d) => d.bedsPer10kPop) },
  { key: 'healthcare_staff_per_10k', domain: 'healthcare', format: 'decimal', combine: 'people', read: (a) => block(a.domains?.healthcareStaff, (d) => d.staffPer10kPop) },
  { key: 'hospital_beds', domain: 'healthcare', format: 'count', combine: 'sum', read: (a) => block(a.domains?.hospitalBeds, (d) => d.totalBeds) },
  { key: 'doctors', domain: 'healthcare', format: 'count', combine: 'sum', read: (a) => block(a.domains?.healthcareStaff, (d) => d.doctors) },
  { key: 'nurses', domain: 'healthcare', format: 'count', combine: 'sum', read: (a) => block(a.domains?.healthcareStaff, (d) => d.nurses) },
  // Economy
  { key: 'real_gdp', domain: 'economy', format: 'rmMillion', combine: 'sum', read: (a) => block(a.domains?.economy, (d) => d.realGdpRmMillion) },
  { key: 'gdp_services', domain: 'economy', format: 'pct', combine: 'gdp', read: (a) => block(a.domains?.economy, (d) => d.servicesPct) },
  { key: 'gdp_manufacturing', domain: 'economy', format: 'pct', combine: 'gdp', read: (a) => block(a.domains?.economy, (d) => d.manufacturingPct) },
  { key: 'gdp_agriculture', domain: 'economy', format: 'pct', combine: 'gdp', read: (a) => block(a.domains?.economy, (d) => d.agriculturePct) },
  { key: 'gdp_construction', domain: 'economy', format: 'pct', combine: 'gdp', read: (a) => block(a.domains?.economy, (d) => d.constructionPct) },
  { key: 'gdp_mining', domain: 'economy', format: 'pct', combine: 'gdp', read: (a) => block(a.domains?.economy, (d) => d.miningPct) },
];

/** Every policy is profiled by these first: who lives there, and what they earn. */
const BASE_PRIORITY = ['total_population', 'households', INCOME_SHARE_KEY, 'income_median', 'poverty_absolute'];

/** The headline figures each detected domain adds to the top of the profile. */
const DOMAIN_PRIORITY: Partial<Record<PolicyDomain, readonly string[]>> = {
  digital: ['internet_access'],
  labour: ['unemployment_rate', 'labour_participation'],
  inflation: ['cpi_overall_yoy', 'cpi_food_yoy'],
  education: ['upper_secondary_completion', 'primary_completion'],
  healthcare: ['hospital_beds_per_10k', 'healthcare_staff_per_10k'],
  economy: ['real_gdp', 'gdp_agriculture'],
};

const ALWAYS: readonly PolicyDomain[] = ['income_poverty', 'demographics'];

/** Builds the profile of the chosen places, or null when none are chosen or the pack holds none of them. */
export function buildPopulationProfile({ pack, selected, domains, incomeLimit }: ProfileInput): PopulationProfile | null {
  const states = pack.states.filter((state) => selected.includes(state.code));
  if (states.length === 0) return null;
  const national = allPlaces.every((code) => selected.includes(code));
  const areas: readonly Area[] = national ? [pack.national] : states;

  const figures = new Map<string, ProfileFigure>();
  const shown: Reading[] = [];
  const share = incomeLimit ? incomeShare(areas, incomeLimit) : null;
  if (share) {
    figures.set(INCOME_SHARE_KEY, share.figure);
    shown.push(...share.readings);
  }
  for (const metric of METRICS) {
    const result = combine(metric, areas);
    if (!result) continue;
    figures.set(metric.key, result.figure);
    shown.push(...result.readings);
  }

  const focus = POLICY_DOMAINS.filter((domain) => domains.includes(domain) && !ALWAYS.includes(domain));
  const priorityKeys = [...BASE_PRIORITY, ...focus.flatMap((domain) => DOMAIN_PRIORITY[domain] ?? [])];
  const priority = priorityKeys.flatMap((key) => figures.get(key) ?? []);
  const more = POLICY_DOMAINS.map((domain) => ({
    domain,
    label: profileWords.domainLabels[domain],
    figures: METRICS.filter((metric) => metric.domain === domain && !priorityKeys.includes(metric.key)).flatMap((metric) => figures.get(metric.key) ?? []),
  })).filter((group) => group.figures.length > 0);

  return { national, places: states.map((state) => state.code), focus, priority, more, sources: sourcesOf(shown), years: yearsOf(shown) };
}

/** Reads one value with its block's year and source, or null when the place has no such block. */
function block<T extends { year: number; source: string }>(data: T | undefined, pick: (data: T) => number): Reading | null {
  return data ? { value: pick(data), year: data.year, source: data.source } : null;
}

/** Works a labour rate out from the places' own totals, in percent; null when a place has no labour block. */
function ratio(areas: readonly Area[], part: (l: LabourBlock) => number, whole: (l: LabourBlock) => number): number | null {
  const blocks = areas.map((area) => area.domains?.labour);
  if (blocks.some((labour) => !labour)) return null;
  const labour = blocks as LabourBlock[];
  const total = labour.reduce((sum, l) => sum + whole(l), 0);
  return total > 0 ? (labour.reduce((sum, l) => sum + part(l), 0) / total) * 100 : null;
}
type LabourBlock = NonNullable<NonNullable<StateData['domains']>['labour']>;

/** Combines one metric across the areas, or null when any of them lacks it (a partial sum would mislead). */
function combine(metric: Metric, areas: readonly Area[]): { figure: ProfileFigure; readings: Reading[] } | null {
  const readings = areas.map(metric.read);
  if (readings.some((reading) => reading === null)) return null;
  const values = readings as Reading[];
  const year = Math.max(...values.map((reading) => reading.year));
  const base = { key: metric.key, label: profileWords.labels[metric.key] ?? metric.key, year, domain: metric.domain };
  const first = values[0];
  if (values.length === 1 && first) return { figure: { ...base, value: formatValue(first.value, metric.format) }, readings: values };

  if (metric.combine === 'range') {
    const low = Math.min(...values.map((reading) => reading.value));
    const high = Math.max(...values.map((reading) => reading.value));
    const value = low === high ? formatValue(low, metric.format) : profileWords.range(formatValue(low, metric.format), formatValue(high, metric.format));
    return { figure: { ...base, value, method: profileWords.methods.range(values.length) }, readings: values };
  }
  const recomputed = metric.recompute?.(areas);
  if (recomputed !== undefined && recomputed !== null) {
    return { figure: { ...base, value: formatValue(recomputed, metric.format), method: profileWords.methods.labourTotals }, readings: values };
  }
  if (metric.combine === 'sum') {
    const total = values.reduce((sum, reading) => sum + reading.value, 0);
    return { figure: { ...base, value: formatValue(total, metric.format), method: profileWords.methods.sum(values.length) }, readings: values };
  }
  const weights = areas.map((area) => weightOf(area, metric.combine));
  if (weights.some((weight) => weight === null)) return null;
  const totalWeight = (weights as number[]).reduce((sum, weight) => sum + weight, 0);
  if (totalWeight <= 0) return null;
  const mean = values.reduce((sum, reading, index) => sum + reading.value * (weights[index] ?? 0), 0) / totalWeight;
  return { figure: { ...base, value: formatValue(mean, metric.format), method: profileWords.methods[metric.combine] }, readings: values };
}

/** The weight of one area in a weighted average: its households, its people, or its GDP. */
function weightOf(area: Area, by: Combine): number | null {
  if (by === 'households') return area.households?.count ?? null;
  if (by === 'people') return area.domains?.demographics?.totalPopulation ?? null;
  if (by === 'gdp') return area.domains?.economy?.realGdpRmMillion ?? null;
  return null;
}

/** The share of households under the policy's income limit, from DOSM's income percentiles, as a range. */
function incomeShare(areas: readonly Area[], limit: IncomeLimit): { figure: ProfileFigure; readings: Reading[] } | null {
  let lower = 0;
  let upper = 0;
  let households = 0;
  for (const area of areas) {
    if (!area.households || area.incomePercentiles.length === 0) return null;
    const range = estimateHouseholds(area, estimateShareBelow(area.incomePercentiles, limit.value, limit.op));
    if (!range) return null;
    lower += range.lower;
    upper += range.upper;
    households += area.households.count;
  }
  if (households <= 0) return null;
  const lowerPct = Math.round((lower / households) * 100);
  const upperPct = Math.round((upper / households) * 100);
  const year = Math.max(...areas.map((area) => area.households?.year ?? 0));
  return {
    figure: {
      key: INCOME_SHARE_KEY,
      label: profileWords.incomeShareLabel(limit),
      value: profileWords.shareRange(lowerPct, upperPct),
      detail: profileWords.householdRange(lower, upper),
      method: areas.length > 1 ? profileWords.methods.percentiles : undefined,
      year,
      domain: 'income_poverty',
    },
    readings: areas.flatMap((area) => {
      const source = area.sources.find((entry) => entry.includes('percentile'));
      return source ? [{ value: 0, year: area.incomeYear, source }] : [];
    }),
  };
}

/** Writes a value the way its kind reads: 1,130,600 · RM7,712 · 27.4% · 13.3 · 0.348 · RM170,948 million. */
export function formatValue(value: number, format: Format): string {
  switch (format) {
    case 'count': return Math.round(value).toLocaleString('en-GB');
    case 'rm': return `RM${Math.round(value).toLocaleString('en-GB')}`;
    case 'pct': return `${value.toFixed(1)}%`;
    case 'decimal': return value.toFixed(1);
    case 'gini': return value.toFixed(3);
    case 'rmMillion': return `RM${Math.round(value).toLocaleString('en-GB')} million`;
  }
}

/** The distinct DOSM catalogues behind the figures shown, each with its latest year, named in plain words. */
function sourcesOf(readings: readonly Reading[]): ProfileSource[] {
  const byUrl = new Map<string, number>();
  for (const { source, year } of readings) {
    const url = source.trim().split(/\s+/)[0] ?? '';
    if (!url.startsWith('https://')) continue;
    byUrl.set(url, Math.max(year, byUrl.get(url) ?? 0));
  }
  return [...byUrl].map(([url, year]) => ({ name: profileWords.sourceName(url), url, year }));
}

/** The span of reference years behind the figures shown. */
function yearsOf(readings: readonly Reading[]): { from: number; to: number } | null {
  if (readings.length === 0) return null;
  const years = readings.map((reading) => reading.year);
  return { from: Math.min(...years), to: Math.max(...years) };
}
