import { describe, expect, it } from 'vitest';
import type { Citizen, CitizenProfile, StateCode } from '../types/citizen.js';
import type { DataPack, StateData } from '../types/dataPack.js';
import { ImpactDeltaSchema, PopulationImpactSchema } from '../types/impact.js';
import type { Journey, Outcome } from '../types/journey.js';
import { computeImpactDelta, computePopulationImpact } from './populationImpact.js';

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
