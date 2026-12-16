import type { Citizen, StateCode } from '../types/citizen.js';
import { StateCodeSchema } from '../types/citizen.js';
import type { DataPack, StateData } from '../types/dataPack.js';
import type {
  AssumedCoverage,
  ImpactDelta,
  OutcomeBreakdown,
  OutcomeCount,
  PopulationImpact,
  StateImpact,
  StateImpactDelta,
  VulnerableGroupImpact,
  VulnerableGroupKey,
} from '../types/impact.js';
import type { Journey, Outcome } from '../types/journey.js';
import type { PolicyModel } from '../types/policy.js';
import { readChoice, readNumber } from './factReader.js';
import { runJourney } from './journeyRunner.js';
import { generateStratifiedCitizens } from './stratifiedCitizens.js';

// OpenDOSM-weighted population impact projection, 10,000-profile in-memory statistical
// microsimulation, and Before/After version delta computation. Weights only stratified
// citizens (or pairwise citizens when neither stratified nor private rows exist). Never
// weights AI-generated architect edge cases or private CSV rows.

export const DEFAULT_MICROSIM_COUNT = 10_000;
export const MICROSIM_CAVEAT =
  'Population estimates are modelled from 10,000 OpenDOSM synthetic profiles and are conditional on the synthetic population model.';

export interface PopulationImpactInput {
  dataPack: DataPack;
  citizens: Citizen[];
  journeys: Journey[];
  states?: StateCode[];
}

export interface MicrosimulationOptions {
  model: PolicyModel;
  dataPack: DataPack;
  states: StateCode[];
  seed: string | number;
  version?: number;
  count?: number;
}

interface WeightedRecord {
  citizen: Citizen;
  outcome: Outcome;
  state: StateCode;
  weight: number;
}

interface OutcomeAccumulator {
  eligibleW: number;
  eligibleC: number;
  blockedW: number;
  blockedC: number;
  notCoveredW: number;
  notCoveredC: number;
  unclearW: number;
  unclearC: number;
}

// Households whose journey assumed who is covered (journey.assumed): their weight, the Blocked ones, and the facts assumed.
interface AssumedAccumulator {
  count: number;
  weight: number;
  blockedWeight: number;
  unchecked: string[];
}

interface VulnerableGroupSpec {
  key: VulnerableGroupKey;
  label: string;
  labelBm: string;
  matches: (citizen: Citizen) => boolean;
}

const APP_CHOICES = ['usable', 'not_usable'] as const;

const VULNERABLE_GROUPS: readonly VulnerableGroupSpec[] = [
  {
    key: 'hardcore_poverty',
    label: 'Hardcore poverty (Miskin Tegar)',
    labelBm: 'Miskin Tegar',
    matches: citizen => citizen.profile?.povertyStatus === 'hardcore',
  },
  {
    key: 'senior',
    label: 'Seniors (60+)',
    labelBm: 'Warga Emas (60+)',
    matches: citizen => {
      if (citizen.profile) return citizen.profile.ageBand === 'senior';
      const age = readNumber(citizen, 'age');
      return typeof age === 'number' && age >= 60;
    },
  },
  {
    key: 'no_internet',
    label: 'No internet access',
    labelBm: 'Tiada Internet',
    matches: citizen => {
      if (citizen.profile) return !citizen.profile.hasInternet;
      return readChoice(citizen, 'appAccess', APP_CHOICES) === 'not_usable';
    },
  },
  {
    key: 'unemployed',
    label: 'Unemployed',
    labelBm: 'Penganggur',
    matches: citizen => citizen.profile?.employmentStatus === 'unemployed',
  },
  {
    key: 'non_citizen',
    label: 'Non-citizens',
    labelBm: 'Bukan Warganegara',
    matches: citizen => citizen.profile?.citizenship === 'non_citizen',
  },
];

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function emptyAcc(): OutcomeAccumulator {
  return {
    eligibleW: 0,
    eligibleC: 0,
    blockedW: 0,
    blockedC: 0,
    notCoveredW: 0,
    notCoveredC: 0,
    unclearW: 0,
    unclearC: 0,
  };
}

function addOutcome(acc: OutcomeAccumulator, outcome: Outcome, weight: number): void {
  switch (outcome) {
    case 'route_open':
      acc.eligibleW += weight;
      acc.eligibleC += 1;
      break;
    case 'blocked':
      acc.blockedW += weight;
      acc.blockedC += 1;
      break;
    case 'excluded':
      acc.notCoveredW += weight;
      acc.notCoveredC += 1;
      break;
    case 'unknown':
      acc.unclearW += weight;
      acc.unclearC += 1;
      break;
  }
}

function toOutcomeCount(weighted: number, totalWeighted: number, sampleCount: number): OutcomeCount {
  return {
    pct: totalWeighted > 0 ? round1((weighted / totalWeighted) * 100) : 0,
    households: Math.round(weighted),
    sampleCount,
  };
}

function toBreakdown(acc: OutcomeAccumulator): OutcomeBreakdown {
  const totalWeighted = acc.eligibleW + acc.blockedW + acc.notCoveredW + acc.unclearW;
  return {
    eligible: toOutcomeCount(acc.eligibleW, totalWeighted, acc.eligibleC),
    blocked: toOutcomeCount(acc.blockedW, totalWeighted, acc.blockedC),
    notCovered: toOutcomeCount(acc.notCoveredW, totalWeighted, acc.notCoveredC),
    unclear: toOutcomeCount(acc.unclearW, totalWeighted, acc.unclearC),
  };
}

/** Adds one household's weight when its journey assumed who is covered; any other journey adds nothing. */
function addAssumed(acc: AssumedAccumulator, journey: Pick<Journey, 'outcome' | 'assumed'>, weight: number): void {
  if (!journey.assumed) return;
  acc.count += 1;
  acc.weight += weight;
  if (journey.outcome === 'blocked') acc.blockedWeight += weight;
  for (const fact of journey.assumed.unchecked) {
    if (!acc.unchecked.includes(fact)) acc.unchecked.push(fact);
  }
}

/** Gives the impact's assumedCoverage, with its share of all households rounded as the outcome shares are, or nothing
 * when no household was assumed, so an estimate that assumed nothing keeps its shape. */
function toAssumedCoverage(acc: AssumedAccumulator, overall: OutcomeAccumulator): { assumedCoverage?: AssumedCoverage } {
  if (acc.count === 0) return {};
  const totalWeighted = overall.eligibleW + overall.blockedW + overall.notCoveredW + overall.unclearW;
  const { pct, households } = toOutcomeCount(acc.weight, totalWeighted, acc.count);
  return { assumedCoverage: { unchecked: [...acc.unchecked], households, pct, blockedHouseholds: Math.round(acc.blockedWeight) } };
}

function readStateCode(citizen: Citizen): StateCode | undefined {
  const value = readChoice(citizen, 'state', StateCodeSchema.options);
  return value === 'unknown' ? undefined : value;
}

/** Selects citizens eligible for OpenDOSM household weighting (never architect or private_row). */
function selectWeightableCitizens(citizens: Citizen[]): Citizen[] {
  const hasStratified = citizens.some(citizen => citizen.origin === 'stratified');
  if (hasStratified) return citizens.filter(citizen => citizen.origin === 'stratified');
  const hasPrivate = citizens.some(citizen => citizen.origin === 'private_row');
  if (hasPrivate) return [];
  return citizens.filter(citizen => citizen.origin === 'pairwise');
}

/** Computes OpenDOSM household-weighted population impact across states and vulnerable groups. */
export function computePopulationImpact(input: PopulationImpactInput): PopulationImpact | null {
  const eligibleCitizens = selectWeightableCitizens(input.citizens);
  if (eligibleCitizens.length === 0) return null;

  const journeyByCitizen = new Map<string, Journey>();
  for (const journey of input.journeys) {
    journeyByCitizen.set(journey.citizenId, journey);
  }

  const stateDataMap = new Map<StateCode, StateData>(input.dataPack.states.map(state => [state.code, state]));
  const allowedStates = input.states && input.states.length > 0 ? new Set<StateCode>(input.states) : undefined;

  const byStateCitizens = new Map<StateCode, { citizen: Citizen; journey: Journey }[]>();
  const stateOrder: StateCode[] = [];

  for (const citizen of eligibleCitizens) {
    const journey = journeyByCitizen.get(citizen.id);
    if (!journey) continue;
    const stateCode = readStateCode(citizen);
    if (!stateCode) continue;
    if (allowedStates && !allowedStates.has(stateCode)) continue;
    const stateData = stateDataMap.get(stateCode);
    if (!stateData?.households || stateData.households.count <= 0) continue;

    let bucket = byStateCitizens.get(stateCode);
    if (!bucket) {
      bucket = [];
      byStateCitizens.set(stateCode, bucket);
      stateOrder.push(stateCode);
    }
    bucket.push({ citizen, journey });
  }

  if (stateOrder.length === 0) return null;

  // Preserve requested state order if `input.states` was given; otherwise first-seen order.
  const orderedStates: StateCode[] = input.states && input.states.length > 0
    ? [...new Set(input.states)].filter(code => byStateCitizens.has(code))
    : stateOrder;

  const overallAcc = emptyAcc();
  const assumedAcc: AssumedAccumulator = { count: 0, weight: 0, blockedWeight: 0, unchecked: [] };
  const byState: StateImpact[] = [];
  const allRecords: WeightedRecord[] = [];
  let totalHouseholds = 0;
  let sampleSize = 0;
  let dataYear = input.dataPack.national.households?.year ?? input.dataPack.national.incomeYear;

  for (const code of orderedStates) {
    const entries = byStateCitizens.get(code)!;
    const stateData = stateDataMap.get(code)!;
    const stateHouseholds = stateData.households!.count;
    const stateWeight = stateHouseholds / entries.length;
    const stateAcc = emptyAcc();

    dataYear = Math.max(dataYear, stateData.households!.year);
    totalHouseholds += stateHouseholds;
    sampleSize += entries.length;

    for (const { citizen, journey } of entries) {
      addOutcome(stateAcc, journey.outcome, stateWeight);
      addOutcome(overallAcc, journey.outcome, stateWeight);
      addAssumed(assumedAcc, journey, stateWeight);
      allRecords.push({ citizen, outcome: journey.outcome, state: code, weight: stateWeight });
    }

    byState.push({
      state: code,
      stateName: stateData.name,
      totalHouseholds: stateHouseholds,
      sampleSize: entries.length,
      outcomes: toBreakdown(stateAcc),
    });
  }

  const vulnerableGroups: VulnerableGroupImpact[] = VULNERABLE_GROUPS.map(group => {
    const groupAcc = emptyAcc();
    let groupSample = 0;
    let groupWeight = 0;
    for (const record of allRecords) {
      if (!group.matches(record.citizen)) continue;
      groupSample += 1;
      groupWeight += record.weight;
      addOutcome(groupAcc, record.outcome, record.weight);
    }
    return {
      key: group.key,
      label: group.label,
      labelBm: group.labelBm,
      sampleSize: groupSample,
      projectedHouseholds: Math.round(groupWeight),
      outcomes: toBreakdown(groupAcc),
    };
  });

  return {
    sampleSize,
    totalHouseholds,
    statesIncluded: orderedStates,
    overall: toBreakdown(overallAcc),
    byState,
    vulnerableGroups,
    dataYear,
    ...toAssumedCoverage(assumedAcc, overallAcc),
  };
}

/**
 * Runs a fast, deterministic, in-memory statistical microsimulation across `count` (default 10,000)
 * OpenDOSM synthetic profiles, evaluates each through `runJourney` directly into household-weighted
 * accumulators, and discards all raw profiles and journeys so only the compact PopulationImpact is returned.
 */
export function runStatisticalMicrosimulation(options: MicrosimulationOptions): PopulationImpact | null {
  const count = options.count ?? DEFAULT_MICROSIM_COUNT;
  const version = options.version ?? 1;
  if (count <= 0 || options.states.length === 0) return null;

  const stateDataMap = new Map<StateCode, StateData>(options.dataPack.states.map(state => [state.code, state]));
  const validStates: StateCode[] = [];
  const seenStates = new Set<StateCode>();
  for (const code of options.states) {
    if (seenStates.has(code)) continue;
    const stateData = stateDataMap.get(code);
    if (!stateData?.households || stateData.households.count <= 0) continue;
    seenStates.add(code);
    validStates.push(code);
  }
  if (validStates.length === 0) return null;

  const profiles = generateStratifiedCitizens({
    dataPack: options.dataPack,
    states: validStates,
    seed: options.seed,
    version,
    count,
    lightweight: true,
  });
  if (profiles.length === 0) return null;

  const stateCounts = new Map<StateCode, number>();
  for (const citizen of profiles) {
    const code = readStateCode(citizen);
    if (!code || !seenStates.has(code)) continue;
    stateCounts.set(code, (stateCounts.get(code) ?? 0) + 1);
  }

  const orderedStates = validStates.filter(code => (stateCounts.get(code) ?? 0) > 0);
  if (orderedStates.length === 0) return null;

  interface StateBucket {
    stateData: StateData;
    sampleSize: number;
    weight: number;
    acc: OutcomeAccumulator;
  }

  const stateBuckets = new Map<StateCode, StateBucket>();
  let totalHouseholds = 0;
  let sampleSize = 0;
  let dataYear = options.dataPack.national.households?.year ?? options.dataPack.national.incomeYear;

  for (const code of orderedStates) {
    const stateData = stateDataMap.get(code)!;
    const stateSample = stateCounts.get(code)!;
    const stateHouseholds = stateData.households!.count;
    dataYear = Math.max(dataYear, stateData.households!.year);
    totalHouseholds += stateHouseholds;
    sampleSize += stateSample;
    stateBuckets.set(code, {
      stateData,
      sampleSize: stateSample,
      weight: stateHouseholds / stateSample,
      acc: emptyAcc(),
    });
  }

  const overallAcc = emptyAcc();
  const assumedAcc: AssumedAccumulator = { count: 0, weight: 0, blockedWeight: 0, unchecked: [] };
  const groupAccs = VULNERABLE_GROUPS.map(spec => ({
    spec,
    sampleSize: 0,
    weight: 0,
    acc: emptyAcc(),
  }));

  for (const citizen of profiles) {
    const code = readStateCode(citizen);
    if (!code) continue;
    const bucket = stateBuckets.get(code);
    if (!bucket) continue;
    // The same runJourney the citizens go through, so the estimate and the journeys share one rulebook.
    const journey = runJourney(options.model, version, citizen);
    const outcome = journey.outcome;
    const weight = bucket.weight;
    addOutcome(bucket.acc, outcome, weight);
    addOutcome(overallAcc, outcome, weight);
    addAssumed(assumedAcc, journey, weight);

    for (const group of groupAccs) {
      if (!group.spec.matches(citizen)) continue;
      group.sampleSize += 1;
      group.weight += weight;
      addOutcome(group.acc, outcome, weight);
    }
  }

  const byState: StateImpact[] = orderedStates.map(code => {
    const bucket = stateBuckets.get(code)!;
    return {
      state: code,
      stateName: bucket.stateData.name,
      totalHouseholds: bucket.stateData.households!.count,
      sampleSize: bucket.sampleSize,
      outcomes: toBreakdown(bucket.acc),
    };
  });

  const vulnerableGroups: VulnerableGroupImpact[] = groupAccs.map(group => ({
    key: group.spec.key,
    label: group.spec.label,
    labelBm: group.spec.labelBm,
    sampleSize: group.sampleSize,
    projectedHouseholds: Math.round(group.weight),
    outcomes: toBreakdown(group.acc),
  }));

  const caveat = sampleSize === DEFAULT_MICROSIM_COUNT
    ? MICROSIM_CAVEAT
    : `Population estimates are modelled from ${sampleSize.toLocaleString('en-US')} OpenDOSM synthetic profiles and are conditional on the synthetic population model.`;

  return {
    sampleSize,
    totalHouseholds,
    statesIncluded: orderedStates,
    overall: toBreakdown(overallAcc),
    byState,
    vulnerableGroups,
    dataYear,
    method: 'statistical_microsimulation',
    caveat,
    ...toAssumedCoverage(assumedAcc, overallAcc),
  };
}

/** Computes Before vs After household and percentage-point deltas between two population impact snapshots. */
export function computeImpactDelta(
  before: PopulationImpact,
  after: PopulationImpact,
  fromVersion: number,
  toVersion: number,
): ImpactDelta {
  const beforeByState = new Map<StateCode, StateImpact>(before.byState.map(item => [item.state, item]));
  const afterByState = new Map<StateCode, StateImpact>(after.byState.map(item => [item.state, item]));

  const stateCodes: StateCode[] = [];
  const seen = new Set<StateCode>();
  for (const item of after.byState) {
    if (!seen.has(item.state)) {
      seen.add(item.state);
      stateCodes.push(item.state);
    }
  }
  for (const item of before.byState) {
    if (!seen.has(item.state)) {
      seen.add(item.state);
      stateCodes.push(item.state);
    }
  }

  const byStateDelta: StateImpactDelta[] = stateCodes.map(code => {
    const beforeState = beforeByState.get(code);
    const afterState = afterByState.get(code);
    return {
      state: code,
      stateName: afterState?.stateName ?? beforeState?.stateName ?? code,
      eligibleHouseholdsDelta: (afterState?.outcomes.eligible.households ?? 0) - (beforeState?.outcomes.eligible.households ?? 0),
      blockedHouseholdsDelta: (afterState?.outcomes.blocked.households ?? 0) - (beforeState?.outcomes.blocked.households ?? 0),
    };
  });

  return {
    fromVersion,
    toVersion,
    eligibleHouseholdsDelta: after.overall.eligible.households - before.overall.eligible.households,
    eligiblePctDelta: round1(after.overall.eligible.pct - before.overall.eligible.pct),
    blockedHouseholdsDelta: after.overall.blocked.households - before.overall.blocked.households,
    blockedPctDelta: round1(after.overall.blocked.pct - before.overall.blocked.pct),
    notCoveredHouseholdsDelta: after.overall.notCovered.households - before.overall.notCovered.households,
    notCoveredPctDelta: round1(after.overall.notCovered.pct - before.overall.notCovered.pct),
    unclearHouseholdsDelta: after.overall.unclear.households - before.overall.unclear.households,
    unclearPctDelta: round1(after.overall.unclear.pct - before.overall.unclear.pct),
    byStateDelta,
    ...(before.assumedCoverage || after.assumedCoverage ? { assumedCoverage: true } : {}),
  };
}
