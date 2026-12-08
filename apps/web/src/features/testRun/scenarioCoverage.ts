import {
  StateCodeSchema, buildFactorCatalogue, levelOf,
  type Citizen, type CoverageReport, type Factor, type FactorKey, type Journey, type Outcome, type PolicyModel, type StateCode,
} from '@civic/core';

// Policy-aware scenario coverage for Step 3. It replaces the fixed income × access Situation Map, which stayed empty
// for any policy without an income rule (BUG-01): every citizen's income band read as null, so no cell ever filled.
// Dimensions are the run's own coverage factors, built by @civic/core's buildFactorCatalogue from the confirmed rules
// and the regions the citizens live in, so the matrix and the run's saved coverage report count the same scenarios.
// The summary keeps the saved report's numbers and its three exclusive categories: a scenario is tested, not tested,
// or has no data, and "no data" is never part of the testable denominator (BUG-06).

export type ScenarioStatus = 'tested' | 'not_tested' | 'insufficient' | 'not_applicable' | 'inconclusive';

export interface ScenarioCell {
  row: string;
  column: string;
  count: number;
  status: ScenarioStatus;
  outcomes: Record<Outcome, number>;
}

export interface ScenarioMatrix { rowKey: FactorKey; columnKey: FactorKey; rows: string[]; columns: string[]; cells: ScenarioCell[] }

export interface LevelRow { factor: FactorKey; level: string; count: number; status: ScenarioStatus; outcomes: Record<Outcome, number> }

export interface CoverageSummary {
  /** Every pair-of-levels scenario the run's factors give. */
  total: number;
  /** total minus the scenarios that cannot be measured. */
  testable: number;
  /** Tested with at least one classifiable outcome. */
  tested: number;
  /** Tested, but every citizen in it was Unclear. */
  inconclusive: number;
  notTested: number;
  insufficient: number;
}

const ROW_PRIORITY: FactorKey[] = ['incomeBand', 'ageBand', 'state', 'onRecipientList', 'hasHelper', 'actsOnDay', 'counterReachable', 'appAccess'];
const COLUMN_PRIORITY: FactorKey[] = ['appAccess', 'counterReachable', 'hasHelper', 'onRecipientList', 'actsOnDay', 'state', 'ageBand', 'incomeBand'];

/** No outcomes yet. */
function noOutcomes(): Record<Outcome, number> {
  return { route_open: 0, blocked: 0, excluded: 0, unknown: 0 };
}

/** The distinct, known states the citizens live in, in first-seen order. */
export function statesOfCitizens(model: PolicyModel, citizens: Citizen[]): StateCode[] {
  const found = citizens.map((citizen) => StateCodeSchema.safeParse(levelOf('state', model, citizen)));
  return [...new Set(found.flatMap((state) => (state.success ? [state.data] : [])))];
}

/** The citizens a run walked, paired with their journeys, in journey order. */
export function runCases(citizens: Citizen[], journeys: Journey[]): { citizen: Citizen; journey: Journey }[] {
  const byId = new Map(citizens.map((citizen) => [citizen.id, citizen]));
  return journeys.flatMap((journey) => {
    const citizen = byId.get(journey.citizenId);
    return citizen ? [{ citizen, journey }] : [];
  });
}

/** The run's scenario dimensions: the factors its coverage was measured on. */
export function scenarioFactors(model: PolicyModel, citizens: Citizen[]): Factor[] {
  return buildFactorCatalogue(model, statesOfCitizens(model, citizens));
}

/** Picks the default matrix: an eligibility dimension down the side and an access dimension across, when both exist. */
export function defaultDimensions(factors: Factor[]): [FactorKey, FactorKey] | null {
  if (factors.length < 2) return null;
  const keys = factors.map((factor) => factor.key);
  const row = ROW_PRIORITY.find((key) => keys.includes(key)) ?? keys[0]!;
  const column = COLUMN_PRIORITY.find((key) => key !== row && keys.includes(key)) ?? keys.find((key) => key !== row)!;
  return [row, column];
}

/** A scenario's status from its citizens and whether both its levels can be measured. */
function statusOf(measurable: boolean, outcomes: Record<Outcome, number>): ScenarioStatus {
  if (!measurable) return 'insufficient';
  const count = Object.values(outcomes).reduce((sum, value) => sum + value, 0);
  if (count === 0) return 'not_tested';
  return outcomes.unknown === count ? 'inconclusive' : 'tested';
}

/** Builds the matrix of two dimensions: one cell per pair of levels with its citizens' outcomes and its status. */
export function scenarioMatrix(
  model: PolicyModel,
  factors: Factor[],
  dimensions: [FactorKey, FactorKey],
  cases: { citizen: Citizen; journey: Journey }[],
): ScenarioMatrix | null {
  const [rowKey, columnKey] = dimensions;
  const rowFactor = factors.find((factor) => factor.key === rowKey);
  const columnFactor = factors.find((factor) => factor.key === columnKey);
  if (!rowFactor || !columnFactor || rowKey === columnKey) return null;
  const tallies = new Map<string, Record<Outcome, number>>();
  for (const { citizen, journey } of cases) {
    const key = `${levelOf(rowKey, model, citizen)}|${levelOf(columnKey, model, citizen)}`;
    const tally = tallies.get(key) ?? noOutcomes();
    tally[journey.outcome] += 1;
    tallies.set(key, tally);
  }
  const cells = rowFactor.levels.flatMap((row) => columnFactor.levels.map((column) => {
    const outcomes = tallies.get(`${row}|${column}`) ?? noOutcomes();
    const measurable = rowFactor.measurable[row] !== false && columnFactor.measurable[column] !== false;
    const count = Object.values(outcomes).reduce((sum, value) => sum + value, 0);
    return { row, column, count, outcomes, status: statusOf(measurable, outcomes) };
  }));
  return { rowKey, columnKey, rows: [...rowFactor.levels], columns: [...columnFactor.levels], cells };
}

/** Lists each level of each dimension with its citizens, for a policy with fewer than two dimensions to combine. */
export function levelTable(model: PolicyModel, factors: Factor[], cases: { citizen: Citizen; journey: Journey }[]): LevelRow[] {
  return factors.flatMap((factor) => factor.levels.map((level) => {
    const outcomes = noOutcomes();
    for (const { citizen, journey } of cases) {
      if (levelOf(factor.key, model, citizen) === level) outcomes[journey.outcome] += 1;
    }
    const count = Object.values(outcomes).reduce((sum, value) => sum + value, 0);
    return { factor: factor.key, level, count, outcomes, status: statusOf(factor.measurable[level] !== false, outcomes) };
  }));
}

/** Counts the measurable scenarios every one of whose citizens was Unclear. */
export function countInconclusive(model: PolicyModel, factors: Factor[], cases: { citizen: Citizen; journey: Journey }[]): number {
  const levels = cases.map(({ citizen, journey }) => ({
    outcome: journey.outcome,
    at: Object.fromEntries(factors.map((factor) => [factor.key, levelOf(factor.key, model, citizen)])) as Partial<Record<FactorKey, string | null>>,
  }));
  let inconclusive = 0;
  factors.forEach((first, i) => {
    for (const second of factors.slice(i + 1)) {
      for (const a of first.levels) {
        for (const b of second.levels) {
          if (first.measurable[a] === false || second.measurable[b] === false) continue;
          const inside = levels.filter((entry) => entry.at[first.key] === a && entry.at[second.key] === b);
          if (inside.length > 0 && inside.every((entry) => entry.outcome === 'unknown')) inconclusive += 1;
        }
      }
    }
  });
  return inconclusive;
}

/** The coverage summary from the run's saved report, with tested scenarios split from inconclusive ones. */
export function coverageSummary(coverage: CoverageReport, inconclusive: number): CoverageSummary {
  const insufficient = coverage.noData;
  const testable = coverage.total - insufficient;
  const notTested = coverage.uncovered.length;
  const covered = Math.min(coverage.covered, testable);
  const shownInconclusive = Math.min(inconclusive, covered);
  return { total: coverage.total, testable, tested: covered - shownInconclusive, inconclusive: shownInconclusive, notTested, insufficient };
}

/** The first condition's limit on a numeric field, for writing levels such as "Below income limit RM5,000". */
export function limitsOf(model: PolicyModel): { income?: number; age?: number } {
  const conditions = model.rules.flatMap((rule) => (rule.kind === 'eligibility' ? rule.conditions : []));
  const income = conditions.find((condition) => condition.field === 'householdIncome');
  const age = conditions.find((condition) => condition.field === 'age');
  return {
    ...(income && 'value' in income ? { income: income.value } : {}),
    ...(age && 'value' in age ? { age: age.value } : {}),
  };
}
