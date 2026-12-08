import { describe, expect, it } from 'vitest';
import type { DataPack, StateCode, StateData } from '@civic/core';
import { allPlaces } from './placeGroups';
import { buildPopulationProfile, formatValue, type PopulationProfile } from './populationProfileFacts';

const SRC = 'https://open.dosm.gov.my/data-catalogue';

/** A place with every DOSM domain, its figures scaled by the given population and household counts. */
function place(code: StateCode | 'MY', people: number, households: number, values: { median: number; poverty: number; internet: number; employed: number; unemployed: number; outside: number }): StateData {
  return {
    code: code as StateCode, name: code, region: 'west', incomeYear: 2024,
    // Income percentiles rising by RM100 a step: 46 full bins sit under RM4,670.
    incomePercentiles: Array.from({ length: 100 }, (_, index) => ({ p: index + 1, min: index * 100, max: index === 99 ? null : (index + 1) * 100 })),
    households: { year: 2024, count: households },
    internetAccessPct: { year: 2025, value: values.internet },
    sources: [`${SRC}/hies_state_percentile (2024)`, `${SRC}/hh_profile_state (2024)`, `${SRC}/hh_access_internet (2025)`],
    domains: {
      income: { year: 2024, source: `${SRC}/hies_state`, meanMonthlyRm: values.median + 1000, medianMonthlyRm: values.median, expenditureMeanMonthlyRm: 5000, gini: 0.35 },
      poverty: { year: 2024, source: `${SRC}/hh_poverty_state`, absolutePct: values.poverty, hardcorePct: 0.1, relativePct: 12 },
      demographics: { year: 2023, source: `${SRC}/population_state`, totalPopulation: people, youthSharePct: 25, workingAgeSharePct: 66, seniorSharePct: 11, femaleSharePct: 48, citizenSharePct: 90 },
      labour: { year: 2025, source: `${SRC}/lfs_state_sex`, participationRatePct: 70, unemploymentRatePct: 3, employed: values.employed, unemployed: values.unemployed, outsideLabourForce: values.outside, femaleParticipationRatePct: 55 },
      education: { year: 2025, source: `${SRC}/completion_school_state`, primaryCompletionPct: 97, lowerSecondaryCompletionPct: 96, upperSecondaryCompletionPct: 90 },
    },
  };
}

const SWK = place('SWK', 2_500_000, 600_000, { median: 5000, poverty: 10, internet: 90, employed: 1_000_000, unemployed: 50_000, outside: 450_000 });
const SGR = place('SGR', 7_500_000, 1_800_000, { median: 10000, poverty: 2, internet: 99, employed: 3_000_000, unemployed: 100_000, outside: 900_000 });
const NATIONAL = { ...place('MY', 33_000_000, 8_000_000, { median: 7000, poverty: 6, internet: 96, employed: 16_000_000, unemployed: 500_000, outside: 7_000_000 }), code: 'MY' } as unknown as DataPack['national'];
const PACK: DataPack = { builtAt: '2026-12-07T00:00:00.000Z', national: NATIONAL, states: [SWK, SGR] };

/** The profile's figure with this key, from the priority list or any "View all" group. */
function figure(profile: PopulationProfile | null, key: string) {
  return [...(profile?.priority ?? []), ...(profile?.more.flatMap((group) => group.figures) ?? [])].find((item) => item.key === key);
}

describe('buildPopulationProfile', () => {
  it('reads one place as DOSM publishes it, with no method notes', () => {
    const profile = buildPopulationProfile({ pack: PACK, selected: ['SWK'], domains: ['income_poverty', 'demographics'], incomeLimit: null });
    expect(figure(profile, 'total_population')).toMatchObject({ value: '2,500,000', year: 2023 });
    expect(figure(profile, 'total_population')?.method).toBeUndefined();
    expect(figure(profile, 'income_median')).toMatchObject({ value: 'RM5,000' });
    expect(profile?.national).toBe(false);
  });

  it('adds counts, weights shares, recomputes labour rates and shows medians as a range across several places', () => {
    const profile = buildPopulationProfile({ pack: PACK, selected: ['SWK', 'SGR'], domains: ['income_poverty', 'demographics'], incomeLimit: null });
    expect(figure(profile, 'total_population')).toMatchObject({ value: '10,000,000', method: 'Added across 2 places' });
    expect(figure(profile, 'households')).toMatchObject({ value: '2,400,000' });
    // (10% × 600,000 + 2% × 1,800,000) / 2,400,000 = 4.0%
    expect(figure(profile, 'poverty_absolute')).toMatchObject({ value: '4.0%', method: 'Weighted by households' });
    expect(figure(profile, 'income_median')).toMatchObject({ value: 'RM5,000 to RM10,000', method: 'Range across 2 places' });
    // 150,000 unemployed of a 4,150,000 labour force.
    expect(figure(profile, 'unemployment_rate')).toMatchObject({ value: '3.6%', method: 'Worked out from labour force totals' });
  });

  it("uses DOSM's own national figures when every place is chosen", () => {
    const profile = buildPopulationProfile({ pack: PACK, selected: [...allPlaces], domains: [], incomeLimit: null });
    expect(profile?.national).toBe(true);
    expect(figure(profile, 'total_population')).toMatchObject({ value: '33,000,000' });
    expect(figure(profile, 'total_population')?.method).toBeUndefined();
  });

  it('estimates the share under the income limit from the percentiles, as a range with household counts', () => {
    const profile = buildPopulationProfile({ pack: PACK, selected: ['SWK', 'SGR'], domains: [], incomeLimit: { op: '<', value: 4670 } });
    expect(profile?.priority.map((item) => item.key).slice(0, 3)).toEqual(['total_population', 'households', 'income_limit_share']);
    expect(figure(profile, 'income_limit_share')).toMatchObject({
      label: 'Households earning under RM4,670 a month',
      value: 'About 46% to 47%',
      detail: '1,104,000 to 1,128,000 households',
    });
  });

  it("brings forward the policy's detected domains, and keeps the rest behind View all", () => {
    const base = buildPopulationProfile({ pack: PACK, selected: ['SWK'], domains: ['income_poverty', 'demographics'], incomeLimit: null });
    expect(base?.priority.map((item) => item.key)).toEqual(['total_population', 'households', 'income_median', 'poverty_absolute']);
    expect(base?.focus).toEqual([]);
    expect(base?.more.map((group) => group.domain)).toEqual(['income_poverty', 'demographics', 'labour', 'digital', 'education']);

    const digital = buildPopulationProfile({ pack: PACK, selected: ['SWK'], domains: ['income_poverty', 'demographics', 'digital', 'education'], incomeLimit: null });
    expect(digital?.focus).toEqual(['digital', 'education']);
    expect(digital?.priority.map((item) => item.key)).toEqual([
      'total_population', 'households', 'income_median', 'poverty_absolute', 'internet_access', 'upper_secondary_completion', 'primary_completion',
    ]);
    expect(digital?.more.some((group) => group.figures.some((item) => item.key === 'internet_access'))).toBe(false);
  });

  it('never invents a figure the pack lacks: the healthcare domain without its blocks adds nothing', () => {
    const profile = buildPopulationProfile({ pack: PACK, selected: ['SWK'], domains: ['healthcare'], incomeLimit: null });
    expect(profile?.focus).toEqual(['healthcare']);
    expect(figure(profile, 'hospital_beds_per_10k')).toBeUndefined();
    expect(profile?.more.some((group) => group.domain === 'healthcare')).toBe(false);
  });

  it('names its sources and reference years, and is null with nothing chosen', () => {
    const profile = buildPopulationProfile({ pack: PACK, selected: ['SWK'], domains: [], incomeLimit: { op: '<=', value: 5000 } });
    expect(profile?.years).toEqual({ from: 2023, to: 2025 });
    expect(profile?.sources.map((source) => source.name)).toEqual(expect.arrayContaining([
      'DOSM household income percentiles', 'DOSM population', 'DOSM household profile', 'DOSM household internet access', 'DOSM labour force survey',
    ]));
    expect(buildPopulationProfile({ pack: PACK, selected: [], domains: [], incomeLimit: null })).toBeNull();
  });
});

describe('formatValue', () => {
  it('writes each kind of figure the way it reads', () => {
    expect(formatValue(1130600, 'count')).toBe('1,130,600');
    expect(formatValue(7712.4, 'rm')).toBe('RM7,712');
    expect(formatValue(27.44, 'pct')).toBe('27.4%');
    expect(formatValue(0.3481, 'gini')).toBe('0.348');
    expect(formatValue(170947.5, 'rmMillion')).toBe('RM170,948 million');
  });
});
