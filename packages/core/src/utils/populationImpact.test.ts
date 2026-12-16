import { describe, expect, it } from 'vitest';
import type { Citizen, CitizenProfile, StateCode } from '../types/citizen.js';
import type { DataPack, PercentileBin, StateData } from '../types/dataPack.js';
import { ImpactDeltaSchema, PopulationImpactSchema } from '../types/impact.js';
import type { Journey, Outcome } from '../types/journey.js';
import type { PolicyModel } from '../types/policy.js';
import { runJourney } from './journeyRunner.js';
import { checkDeadline, checkRecipientList, evaluateEligibility, findRoute, rulesOfKind } from './rulesEngine.js';
import {
  DEFAULT_MICROSIM_COUNT,
  MICROSIM_CAVEAT,
  computeImpactDelta,
  computePopulationImpact,
  runStatisticalMicrosimulation,
} from './populationImpact.js';
import { generateStratifiedCitizens } from './stratifiedCitizens.js';
import { fixtureModel } from './testFixtures.js';

function stateEntry(code: StateCode, name: string, households: number, year = 2024): StateData {
  return {
    code,
    name,
    region: code === 'SBH' || code === 'SWK' || code === 'LBN' ? 'east' : 'west',
    incomeYear: year,
    incomePercentiles: [{ p: 1, min: 0, max: 1500 }, { p: 100, min: 30000, max: null }],
    households: { year, count: households },
    internetAccessPct: { year: 2025, value: 95 },
    sources: ['https://open.dosm.gov.my/data-catalogue/hh_profile_state (2024)'],
  };
}

const DATA_PACK: DataPack = {
  builtAt: '2026-12-07T00:00:00.000Z',
  national: {
    code: 'MY',
    name: 'Malaysia',
    incomeYear: 2024,
    incomePercentiles: [{ p: 1, min: 0, max: 1500 }],
    households: { year: 2024, count: 1500000 },
    sources: [],
  },
  states: [
    stateEntry('SGR', 'Selangor', 1000000),
    stateEntry('SBH', 'Sabah', 500000),
  ],
};

function makeCitizen(
  id: string,
  state: StateCode,
  origin: Citizen['origin'],
  profileOver: Partial<CitizenProfile> = {},
): Citizen {
  const profile: CitizenProfile = {
    sex: 'female',
    citizenship: 'citizen',
    ageBand: 'working_age',
    employmentStatus: 'employed',
    povertyStatus: 'none',
    belowMeanExpenditure: false,
    hasInternet: true,
    incomePercentile: 50,
    ...profileOver,
  };
  return {
    id,
    name: `Citizen ${id}`,
    story: 'Test citizen.',
    facts: [
      { key: 'state', value: state, source: 'data' },
      { key: 'age', value: profile.ageBand === 'senior' ? 68 : 38, source: 'data' },
      { key: 'appAccess', value: profile.hasInternet ? 'usable' : 'not_usable', source: 'data' },
    ],
    origin,
    round: 1,
    createdInVersion: 1,
    profile,
  };
}

function makeJourney(citizenId: string, outcome: Outcome, version = 1): Journey {
  return { citizenId, version, outcome, steps: [] };
}

describe('computePopulationImpact', () => {
  it('computes exact household-weighted multi-state projections and vulnerable group breakdowns', () => {
    // SGR: 1,000,000 households across 4 stratified citizens => w = 250,000 each
    // SBH:   500,000 households across 2 stratified citizens => w = 250,000 each (Wait: let's use unequal weights!)
    // Use 2 stratified citizens in SGR (w = 500,000) and 5 stratified citizens in SBH (w = 100,000)
    // to prove household-weighting differs from unweighted sample percentages!
    const citizens: Citizen[] = [
      makeCitizen('SGR-1', 'SGR', 'stratified', { povertyStatus: 'none', ageBand: 'working_age', hasInternet: true }),
      makeCitizen('SGR-2', 'SGR', 'stratified', { povertyStatus: 'none', ageBand: 'senior', hasInternet: false }),
      makeCitizen('SBH-1', 'SBH', 'stratified', { povertyStatus: 'hardcore', ageBand: 'senior', hasInternet: false, employmentStatus: 'outside_labour_force' }),
      makeCitizen('SBH-2', 'SBH', 'stratified', { povertyStatus: 'absolute', employmentStatus: 'unemployed' }),
      makeCitizen('SBH-3', 'SBH', 'stratified', { citizenship: 'non_citizen', employmentStatus: 'employed' }),
      makeCitizen('SBH-4', 'SBH', 'stratified', { povertyStatus: 'none' }),
      makeCitizen('SBH-5', 'SBH', 'stratified', { povertyStatus: 'none' }),
    ];

    const journeys: Journey[] = [
      makeJourney('SGR-1', 'route_open'), // +500k eligible
      makeJourney('SGR-2', 'blocked'),    // +500k blocked
      makeJourney('SBH-1', 'blocked'),    // +100k blocked
      makeJourney('SBH-2', 'route_open'), // +100k eligible
      makeJourney('SBH-3', 'excluded'),   // +100k notCovered
      makeJourney('SBH-4', 'unknown'),    // +100k unclear
      makeJourney('SBH-5', 'route_open'), // +100k eligible
    ];

    const impact = computePopulationImpact({
      dataPack: DATA_PACK,
      citizens,
      journeys,
      states: ['SGR', 'SBH'],
    });

    expect(impact).not.toBeNull();
    expect(PopulationImpactSchema.safeParse(impact).success).toBe(true);

    // Total: 1,500,000 households, 7 sample citizens.
    // Eligible: 500k + 100k + 100k = 700k (46.7%, NOT unweighted 3/7 = 42.9%!)
    // Blocked:  500k + 100k = 600k (40.0%, NOT unweighted 2/7 = 28.6%!)
    // NotCov:   100k (6.7%)
    // Unclear:  100k (6.7%)
    expect(impact!.sampleSize).toBe(7);
    expect(impact!.totalHouseholds).toBe(1500000);
    expect(impact!.statesIncluded).toEqual(['SGR', 'SBH']);
    expect(impact!.dataYear).toBe(2024);

    expect(impact!.overall.eligible).toEqual({ pct: 46.7, households: 700000, sampleCount: 3 });
    expect(impact!.overall.blocked).toEqual({ pct: 40, households: 600000, sampleCount: 2 });
    expect(impact!.overall.notCovered).toEqual({ pct: 6.7, households: 100000, sampleCount: 1 });
    expect(impact!.overall.unclear).toEqual({ pct: 6.7, households: 100000, sampleCount: 1 });

    // Per-state checks
    expect(impact!.byState).toHaveLength(2);
    expect(impact!.byState[0]).toMatchObject({
      state: 'SGR',
      stateName: 'Selangor',
      totalHouseholds: 1000000,
      sampleSize: 2,
      outcomes: {
        eligible: { pct: 50, households: 500000, sampleCount: 1 },
        blocked: { pct: 50, households: 500000, sampleCount: 1 },
      },
    });
    expect(impact!.byState[1]).toMatchObject({
      state: 'SBH',
      stateName: 'Sabah',
      totalHouseholds: 500000,
      sampleSize: 5,
      outcomes: {
        eligible: { pct: 40, households: 200000, sampleCount: 2 },
        blocked: { pct: 20, households: 100000, sampleCount: 1 },
        notCovered: { pct: 20, households: 100000, sampleCount: 1 },
        unclear: { pct: 20, households: 100000, sampleCount: 1 },
      },
    });

    // All 5 vulnerable groups with exact English + BM labels and weighted households
    expect(impact!.vulnerableGroups.map(g => ({ key: g.key, label: g.label, labelBm: g.labelBm }))).toEqual([
      { key: 'hardcore_poverty', label: 'Hardcore poverty (Miskin Tegar)', labelBm: 'Miskin Tegar' },
      { key: 'senior', label: 'Seniors (60+)', labelBm: 'Warga Emas (60+)' },
      { key: 'no_internet', label: 'No internet access', labelBm: 'Tiada Internet' },
      { key: 'unemployed', label: 'Unemployed', labelBm: 'Penganggur' },
      { key: 'non_citizen', label: 'Non-citizens', labelBm: 'Bukan Warganegara' },
    ]);

    const byKey = new Map(impact!.vulnerableGroups.map(g => [g.key, g]));
    expect(byKey.get('hardcore_poverty')).toMatchObject({
      sampleSize: 1,
      projectedHouseholds: 100000,
      outcomes: { blocked: { pct: 100, households: 100000, sampleCount: 1 } },
    });
    expect(byKey.get('senior')).toMatchObject({
      sampleSize: 2,
      projectedHouseholds: 600000, // 500k (SGR-2) + 100k (SBH-1)
      outcomes: { blocked: { pct: 100, households: 600000, sampleCount: 2 } },
    });
    expect(byKey.get('no_internet')).toMatchObject({
      sampleSize: 2,
      projectedHouseholds: 600000,
    });
    expect(byKey.get('unemployed')).toMatchObject({
      sampleSize: 1,
      projectedHouseholds: 100000,
      outcomes: { eligible: { pct: 100, households: 100000, sampleCount: 1 } },
    });
    expect(byKey.get('non_citizen')).toMatchObject({
      sampleSize: 1,
      projectedHouseholds: 100000,
      outcomes: { notCovered: { pct: 100, households: 100000, sampleCount: 1 } },
    });
  });

  it('excludes architect and private_row citizens so Rounds 2 & 3 AI edge cases never skew projections', () => {
    const stratified = [
      makeCitizen('ST-1', 'SGR', 'stratified'),
      makeCitizen('ST-2', 'SGR', 'stratified'),
    ];
    const architectEdgeCases = [
      makeCitizen('AI-1', 'SGR', 'architect', { povertyStatus: 'hardcore' }),
      makeCitizen('AI-2', 'SGR', 'architect', { ageBand: 'senior' }),
      makeCitizen('AI-3', 'SGR', 'architect', { hasInternet: false }),
    ];
    const privateRows = [
      makeCitizen('PV-1', 'SGR', 'private_row'),
    ];

    const journeys: Journey[] = [
      makeJourney('ST-1', 'route_open'),
      makeJourney('ST-2', 'route_open'),
      makeJourney('AI-1', 'blocked'),
      makeJourney('AI-2', 'blocked'),
      makeJourney('AI-3', 'blocked'),
      makeJourney('PV-1', 'blocked'),
    ];

    const withExtras = computePopulationImpact({
      dataPack: DATA_PACK,
      citizens: [...stratified, ...architectEdgeCases, ...privateRows],
      journeys,
    });
    const stratifiedOnly = computePopulationImpact({
      dataPack: DATA_PACK,
      citizens: stratified,
      journeys: journeys.slice(0, 2),
    });

    expect(withExtras).toEqual(stratifiedOnly);
    expect(withExtras!.sampleSize).toBe(2);
    expect(withExtras!.overall.eligible).toEqual({ pct: 100, households: 1000000, sampleCount: 2 });
    expect(withExtras!.overall.blocked).toEqual({ pct: 0, households: 0, sampleCount: 0 });
  });

  it('falls back to pairwise only when zero stratified and zero private_row citizens exist, and returns null for private_row-only', () => {
    const pairwise = [
      makeCitizen('PW-1', 'SGR', 'pairwise'),
      makeCitizen('PW-2', 'SGR', 'pairwise'),
    ];
    const architect = [makeCitizen('AI-1', 'SGR', 'architect')];
    const journeys = [
      makeJourney('PW-1', 'route_open'),
      makeJourney('PW-2', 'blocked'),
      makeJourney('AI-1', 'blocked'),
    ];

    const pairwiseImpact = computePopulationImpact({
      dataPack: DATA_PACK,
      citizens: [...pairwise, ...architect],
      journeys,
    });
    expect(pairwiseImpact).not.toBeNull();
    expect(pairwiseImpact!.sampleSize).toBe(2);
    expect(pairwiseImpact!.overall.eligible.households).toBe(500000);
    expect(pairwiseImpact!.overall.blocked.households).toBe(500000);

    // If private_row exists alongside pairwise (and no stratified), do NOT weight against OpenDOSM!
    const withPrivate = computePopulationImpact({
      dataPack: DATA_PACK,
      citizens: [...pairwise, makeCitizen('PV-1', 'SGR', 'private_row')],
      journeys: [...journeys, makeJourney('PV-1', 'blocked')],
    });
    expect(withPrivate).toBeNull();

    // Architect-only returns null
    expect(computePopulationImpact({
      dataPack: DATA_PACK,
      citizens: architect,
      journeys: [makeJourney('AI-1', 'blocked')],
    })).toBeNull();
  });
});

describe('computeImpactDelta', () => {
  it('computes positive and negative household and percentage-point deltas across overall and byState', () => {
    const citizens = [
      makeCitizen('SGR-1', 'SGR', 'stratified'),
      makeCitizen('SGR-2', 'SGR', 'stratified'),
      makeCitizen('SBH-1', 'SBH', 'stratified'),
      makeCitizen('SBH-2', 'SBH', 'stratified'),
    ];

    // V1: 1 eligible in SGR (500k), 1 blocked in SGR (500k), 1 blocked in SBH (250k), 1 unclear in SBH (250k)
    const before = computePopulationImpact({
      dataPack: DATA_PACK,
      citizens,
      journeys: [
        makeJourney('SGR-1', 'route_open', 1),
        makeJourney('SGR-2', 'blocked', 1),
        makeJourney('SBH-1', 'blocked', 1),
        makeJourney('SBH-2', 'unknown', 1),
      ],
    })!;

    // V2: SGR-2 unblocked (+500k eligible, -500k blocked), SBH-2 clarified as excluded (+250k notCovered, -250k unclear)
    const after = computePopulationImpact({
      dataPack: DATA_PACK,
      citizens,
      journeys: [
        makeJourney('SGR-1', 'route_open', 2),
        makeJourney('SGR-2', 'route_open', 2),
        makeJourney('SBH-1', 'blocked', 2),
        makeJourney('SBH-2', 'excluded', 2),
      ],
    })!;

    const delta = computeImpactDelta(before, after, 1, 2);
    expect(ImpactDeltaSchema.safeParse(delta).success).toBe(true);

    expect(delta.fromVersion).toBe(1);
    expect(delta.toVersion).toBe(2);
    expect(delta.eligibleHouseholdsDelta).toBe(500000);
    expect(delta.eligiblePctDelta).toBe(33.4); // 66.7 - 33.3
    expect(delta.blockedHouseholdsDelta).toBe(-500000);
    expect(delta.blockedPctDelta).toBe(-33.3); // 16.7 - 50.0
    expect(delta.notCoveredHouseholdsDelta).toBe(250000);
    expect(delta.notCoveredPctDelta).toBe(16.7);
    expect(delta.unclearHouseholdsDelta).toBe(-250000);
    expect(delta.unclearPctDelta).toBe(-16.7);

    expect(delta.byStateDelta).toEqual([
      { state: 'SGR', stateName: 'Selangor', eligibleHouseholdsDelta: 500000, blockedHouseholdsDelta: -500000 },
      { state: 'SBH', stateName: 'Sabah', eligibleHouseholdsDelta: 0, blockedHouseholdsDelta: 0 },
    ]);
  });
});

function makeBins100(baseMin: number, step: number): PercentileBin[] {
  const bins: PercentileBin[] = [];
  for (let p = 1; p <= 100; p += 1) {
    bins.push({
      p,
      min: Math.round(baseMin + (p - 1) * step),
      max: p === 100 ? null : Math.round(baseMin + p * step - 1),
    });
  }
  return bins;
}

function makeRichState(code: StateCode, name: string, households: number, internetPct: number): StateData {
  return {
    code,
    name,
    region: code === 'SBH' || code === 'SWK' || code === 'LBN' ? 'east' : 'west',
    incomeYear: 2024,
    incomePercentiles: makeBins100(900, 180),
    households: { year: 2024, count: households },
    internetAccessPct: { year: 2025, value: internetPct },
    sources: ['https://open.dosm.gov.my/data-catalogue/hh_profile_state (2024)'],
    domains: {
      income: {
        year: 2024,
        source: 'https://open.dosm.gov.my/data-catalogue/hies_state',
        meanMonthlyRm: 7000,
        medianMonthlyRm: 5800,
        expenditureMeanMonthlyRm: 4500,
        gini: 0.36,
      },
      poverty: {
        year: 2024,
        source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state',
        absolutePct: 6,
        hardcorePct: 1,
        relativePct: 14,
      },
      demographics: {
        year: 2023,
        source: 'https://open.dosm.gov.my/data-catalogue/population_state',
        totalPopulation: households * 3.5,
        youthSharePct: 25,
        workingAgeSharePct: 63,
        seniorSharePct: 12,
        femaleSharePct: 48.5,
        citizenSharePct: 91,
      },
      labour: {
        year: 2025,
        source: 'https://open.dosm.gov.my/data-catalogue/lfs_state_sex',
        participationRatePct: 70,
        unemploymentRatePct: 3.5,
        employed: 1000000,
        unemployed: 35000,
        outsideLabourForce: 450000,
        femaleParticipationRatePct: 56,
      },
    },
  };
}

const ALL_16_PACK: DataPack = {
  builtAt: '2026-12-07T00:00:00.000Z',
  national: {
    code: 'MY',
    name: 'Malaysia',
    incomeYear: 2024,
    incomePercentiles: makeBins100(900, 200),
    households: { year: 2024, count: 9_104_599 },
    sources: [],
  },
  states: [
    makeRichState('JHR', 'Johor', 1_130_600, 99.0),
    makeRichState('KDH', 'Kedah', 565_900, 96.7),
    makeRichState('KTN', 'Kelantan', 390_500, 95.4),
    makeRichState('MLK', 'Melaka', 303_600, 97.3),
    makeRichState('NSN', 'Negeri Sembilan', 353_200, 97.0),
    makeRichState('PHG', 'Pahang', 442_400, 96.1),
    makeRichState('PRK', 'Perak', 718_500, 96.1),
    makeRichState('PLS', 'Perlis', 94_900, 96.9),
    makeRichState('PNG', 'Pulau Pinang', 545_100, 99.7),
    makeRichState('SBH', 'Sabah', 806_300, 82.0),
    makeRichState('SWK', 'Sarawak', 656_300, 88.0),
    makeRichState('SGR', 'Selangor', 2_073_199, 99.6),
    makeRichState('TRG', 'Terengganu', 315_500, 95.4),
    makeRichState('KUL', 'W.P. Kuala Lumpur', 647_100, 100.0),
    makeRichState('LBN', 'W.P. Labuan', 26_700, 99.8),
    makeRichState('PJY', 'W.P. Putrajaya', 34_800, 100.0),
  ],
};

describe('runStatisticalMicrosimulation', () => {
  it('is deterministic for identical seeds, varies across seeds, stays compact, and finishes 10,000 profiles quickly', () => {
    const allCodes = ALL_16_PACK.states.map(s => s.code);
    const model = fixtureModel(['app']);

    const t0 = Date.now();
    const runA1 = runStatisticalMicrosimulation({
      model,
      dataPack: ALL_16_PACK,
      states: allCodes,
      seed: 'proj-1:microsim',
      version: 1,
    });
    const elapsedMs = Date.now() - t0;

    const runA2 = runStatisticalMicrosimulation({
      model,
      dataPack: ALL_16_PACK,
      states: allCodes,
      seed: 'proj-1:microsim',
      version: 1,
    });
    const runB = runStatisticalMicrosimulation({
      model,
      dataPack: ALL_16_PACK,
      states: allCodes,
      seed: 'proj-2:microsim',
      version: 1,
    });

    expect(runA1).not.toBeNull();
    expect(PopulationImpactSchema.safeParse(runA1).success).toBe(true);
    expect(runA1).toEqual(runA2);
    expect(runA1).not.toEqual(runB);
    expect(elapsedMs).toBeLessThan(2000);

    expect(runA1!.sampleSize).toBe(DEFAULT_MICROSIM_COUNT);
    expect(runA1!.totalHouseholds).toBe(9_104_599);
    expect(runA1!.statesIncluded).toHaveLength(16);
    expect(runA1!.byState).toHaveLength(16);
    expect(runA1!.method).toBe('statistical_microsimulation');
    expect(runA1!.caveat).toBe(MICROSIM_CAVEAT);

    // Compact JSON payload: zero raw profiles or journeys retained.
    const serialized = JSON.stringify(runA1);
    expect(serialized.length).toBeLessThan(10_000);
    expect(serialized).not.toContain('CZ-0001');
  });

  it('matches computePopulationImpact math exactly and supports Before/After computeImpactDelta on the same seed', () => {
    const states: StateCode[] = ['SGR', 'SBH'];
    const seed = 'parity-seed:microsim';
    const v1Model = fixtureModel(['app']);
    const v2Model = fixtureModel(['app', 'counter']);

    const microV1 = runStatisticalMicrosimulation({
      model: v1Model,
      dataPack: ALL_16_PACK,
      states,
      seed,
      version: 1,
      count: 1000,
    })!;
    expect(microV1.sampleSize).toBe(1000);
    expect(microV1.caveat).toContain('1,000 OpenDOSM synthetic profiles');

    // Verify exact mathematical equivalence with computePopulationImpact over the same generated profiles.
    const profiles = generateStratifiedCitizens({
      dataPack: ALL_16_PACK,
      states,
      seed,
      version: 1,
      count: 1000,
      lightweight: true,
    });
    const journeys = profiles.map(citizen => runJourney(v1Model, 1, citizen));
    const expected = computePopulationImpact({
      dataPack: ALL_16_PACK,
      citizens: profiles,
      journeys,
      states,
    })!;
    expect({
      sampleSize: microV1.sampleSize,
      totalHouseholds: microV1.totalHouseholds,
      statesIncluded: microV1.statesIncluded,
      overall: microV1.overall,
      byState: microV1.byState,
      vulnerableGroups: microV1.vulnerableGroups,
      dataYear: microV1.dataYear,
    }).toEqual(expected);

    // Adding counter route in V2 on the exact same seed increases eligible households and decreases blocked households.
    const microV2 = runStatisticalMicrosimulation({
      model: v2Model,
      dataPack: ALL_16_PACK,
      states,
      seed,
      version: 2,
      count: 1000,
    })!;
    const delta = computeImpactDelta(microV1, microV2, 1, 2);
    expect(ImpactDeltaSchema.safeParse(delta).success).toBe(true);
    expect(delta.eligibleHouseholdsDelta).toBeGreaterThan(0);
    expect(delta.blockedHouseholdsDelta).toBeLessThan(0);
    expect(delta.byStateDelta).toHaveLength(2);
  });

  it('estimates with the same rulebook as the citizens when who is covered rests on a fact the app cannot check', () => {
    const states: StateCode[] = ['SGR', 'SBH'];
    const seed = 'assumed-seed:microsim';
    const model = vehicleModel();
    const micro = runStatisticalMicrosimulation({ model, dataPack: ALL_16_PACK, states, seed, version: 1, count: 1000 })!;
    const profiles = generateStratifiedCitizens({ dataPack: ALL_16_PACK, states, seed, version: 1, count: 1000, lightweight: true });
    const journeys = profiles.map(citizen => runJourney(model, 1, citizen));
    const expected = computePopulationImpact({ dataPack: ALL_16_PACK, citizens: profiles, journeys, states })!;

    expect(micro.overall).toEqual(expected.overall);
    expect(micro.byState).toEqual(expected.byState);
    expect(micro.vulnerableGroups).toEqual(expected.vulnerableGroups);
    expect(micro.assumedCoverage).toEqual(expected.assumedCoverage);
    expect(PopulationImpactSchema.safeParse(micro).success).toBe(true);
    // Everyone under the income limit is assumed to own a vehicle; some of them then can't use the app and are Blocked.
    expect(micro.overall.blocked.households).toBeGreaterThan(0);
    expect(micro.assumedCoverage?.unchecked).toEqual(['Vehicle ownership']);
    // Upper bound: an assumed household never counts as Can claim, and every Blocked one here rests on the assumption.
    expect(micro.overall.eligible.households).toBe(0);
    expect(micro.assumedCoverage?.blockedHouseholds).toBe(micro.overall.blocked.households);
  });

  it('returns null when no matched states have valid household counts or count <= 0', () => {
    const model = fixtureModel(['app']);
    expect(runStatisticalMicrosimulation({ model, dataPack: ALL_16_PACK, states: [], seed: 'x' })).toBeNull();
    expect(runStatisticalMicrosimulation({ model, dataPack: ALL_16_PACK, states: ['SGR'], seed: 'x', count: 0 })).toBeNull();
    const zeroHouseholdsPack: DataPack = {
      ...DATA_PACK,
      states: [{ ...DATA_PACK.states[0]!, households: { year: 2024, count: 0 } }],
    };
    expect(runStatisticalMicrosimulation({ model, dataPack: zeroHouseholdsPack, states: ['SGR'], seed: 'x' })).toBeNull();
  });
});

/** The app-only fixture model whose income category also needs vehicle ownership, which the app can't check. */
function vehicleModel(): PolicyModel {
  const model = fixtureModel(['app']);
  const income = model.rules.find(rule => rule.id === 'R4');
  if (income?.kind === 'eligibility') income.unchecked = ['Vehicle ownership'];
  return model;
}

/** The app-or-counter fixture model with every stage: citizens only, a senior category, a list with an unclear appeal,
 * a second step whose proxy rule is unclear, and a deadline. */
function everyStageModel(): PolicyModel {
  const model = fixtureModel(['app', 'counter']);
  model.rules.push(
    { id: 'R2', clauseId: '2', quote: 'q', source: 'document', kind: 'eligibility', category: 'Citizens', requiredForAll: true,
      conditions: [{ field: 'citizenship', op: 'in', values: ['citizen'] }] },
    { id: 'R5', clauseId: '5', quote: 'q', source: 'document', kind: 'eligibility', category: 'Senior', conditions: [{ field: 'age', op: '>=', value: 60 }] },
    { id: 'R7', clauseId: '7', quote: 'q', source: 'document', kind: 'list_required', appealAvailable: 'unknown' },
    { id: 'R11', clauseId: '11', quote: 'q', source: 'document', kind: 'step', stepName: 'redeem', order: 2, channels: ['counter'], proxyAllowed: 'unknown' },
    { id: 'R12', clauseId: '12', quote: 'q', source: 'document', kind: 'deadline', stepName: 'redeem', lateOutcome: 'excluded' },
  );
  return model;
}

/** The estimate's own copy of the journey rules from before it used runJourney (populationImpact.ts at ab0b7e5, word for
 * word), kept as the reference the estimate must still match wherever who is covered can be checked. */
function referenceOutcome(model: PolicyModel, citizen: Citizen): Outcome {
  const eligibilityRules = rulesOfKind(model.rules, 'eligibility');
  const listRules = rulesOfKind(model.rules, 'list_required');
  const stepRules = rulesOfKind(model.rules, 'step').sort((a, b) => a.order - b.order);
  const deadlineRules = rulesOfKind(model.rules, 'deadline');
  const elig = evaluateEligibility(eligibilityRules, citizen);
  if (elig.result === 'fail') return 'excluded';
  if (elig.result === 'unknown') return 'unknown';
  for (const rule of listRules) {
    const verdict = checkRecipientList(rule, citizen);
    if (verdict.result === 'fail') return 'blocked';
    if (verdict.result === 'unknown') return 'unknown';
  }
  for (const rule of stepRules) {
    const verdict = findRoute(rule, citizen);
    if (verdict.result === 'fail') return 'blocked';
    if (verdict.result === 'unknown') return 'unknown';
  }
  for (const rule of deadlineRules) {
    const verdict = checkDeadline(rule, citizen);
    if (verdict.result === 'fail') return 'excluded';
    if (verdict.result === 'unknown') return 'unknown';
  }
  return 'route_open';
}

describe('one rulebook: the estimate decides each household with runJourney', () => {
  const profiles = generateStratifiedCitizens({
    dataPack: ALL_16_PACK, states: ALL_16_PACK.states.map(s => s.code), seed: 'equivalence:microsim', version: 1, count: 3000, lightweight: true,
  });

  it.each([
    ['the Appendix A fixture (app only)', fixtureModel(['app'])],
    ['a model with every stage', everyStageModel()],
  ])('gives every profile the same outcome as the old copy on %s, so checkable policies do not move', (_name, model) => {
    const outcomes = new Set<Outcome>();
    const mismatches: string[] = [];
    for (const citizen of profiles) {
      const journey = runJourney(model, 1, citizen);
      outcomes.add(journey.outcome);
      if (journey.assumed) mismatches.push(`${citizen.id} assumed`);
      const reference = referenceOutcome(model, citizen);
      if (journey.outcome !== reference) mismatches.push(`${citizen.id}: ${reference} -> ${journey.outcome}`);
    }
    expect(mismatches).toEqual([]);
    expect(outcomes.size).toBeGreaterThanOrEqual(3);
  });

  it('differs from the old copy only where it assumed who is covered, and never makes an assumed household Can claim', () => {
    const model = vehicleModel();
    const journeys = profiles.map(citizen => ({ citizen, journey: runJourney(model, 1, citizen) }));
    const assumed = journeys.filter(({ journey }) => journey.assumed);
    expect(assumed.length).toBeGreaterThan(0);
    for (const { citizen, journey } of journeys) {
      if (journey.assumed) expect([referenceOutcome(model, citizen), journey.outcome === 'route_open']).toEqual(['unknown', false]);
      else expect(journey.outcome).toBe(referenceOutcome(model, citizen));
    }
    expect(assumed.some(({ journey }) => journey.outcome === 'blocked')).toBe(true);
  });
});

describe('assumedCoverage', () => {
  const vehicle = { ruleId: 'R4', clauseId: '4', unchecked: ['Vehicle ownership'] };
  const vehicleAndTax = { ruleId: 'R4', clauseId: '4', unchecked: ['Vehicle ownership', 'Road tax'] };
  const citizens = [
    makeCitizen('SGR-1', 'SGR', 'stratified'), makeCitizen('SGR-2', 'SGR', 'stratified'),
    ...[1, 2, 3, 4, 5].map(n => makeCitizen(`SBH-${n}`, 'SBH', 'stratified')),
  ];

  it('weights the households whose outcome rests on an assumption, the Blocked ones among them, and the facts, first seen first', () => {
    const journeys: Journey[] = [
      { ...makeJourney('SGR-1', 'blocked'), assumed: vehicle }, // 500k assumed, blocked
      makeJourney('SGR-2', 'route_open'),
      { ...makeJourney('SBH-1', 'unknown'), assumed: vehicleAndTax }, // 100k assumed
      { ...makeJourney('SBH-2', 'blocked'), assumed: vehicle }, // 100k assumed, blocked
      makeJourney('SBH-3', 'blocked'),
      makeJourney('SBH-4', 'excluded'),
      makeJourney('SBH-5', 'unknown'),
    ];
    const impact = computePopulationImpact({ dataPack: DATA_PACK, citizens, journeys, states: ['SGR', 'SBH'] })!;
    expect(impact.assumedCoverage).toEqual({
      unchecked: ['Vehicle ownership', 'Road tax'], households: 700000, pct: 46.7, blockedHouseholds: 600000,
    });
    expect(impact.overall.blocked.households).toBe(700000);
    expect(PopulationImpactSchema.safeParse(impact).success).toBe(true);
  });

  it('is left out when no household was assumed, and the delta flags either side that has it', () => {
    const plain = computePopulationImpact({ dataPack: DATA_PACK, citizens, journeys: citizens.map(c => makeJourney(c.id, 'route_open')) })!;
    expect(plain).not.toHaveProperty('assumedCoverage');
    const assumedJourneys = citizens.map(c => ({ ...makeJourney(c.id, 'blocked'), assumed: vehicle }));
    const assumed = computePopulationImpact({ dataPack: DATA_PACK, citizens, journeys: assumedJourneys })!;
    expect(computeImpactDelta(plain, plain, 1, 2)).not.toHaveProperty('assumedCoverage');
    expect(computeImpactDelta(plain, assumed, 1, 2).assumedCoverage).toBe(true);
    expect(computeImpactDelta(assumed, plain, 1, 2).assumedCoverage).toBe(true);
  });
});
