import { describe, expect, it } from 'vitest';
import {
  fixtureCitizens, fixtureModel, measureCoverage, runJourney, situationCells,
  type Citizen, type CoverageReport, type PolicyModel,
} from '@civic/core';
import {
  countInconclusive, coverageSummary, defaultDimensions, levelTable, limitsOf, runCases, scenarioFactors, scenarioMatrix, statesOfCitizens,
} from './scenarioCoverage';

/** The fixture model with its income condition taken out, as a policy that tests no income (BUDI MADANI's case). A
 * category left with no condition is dropped: kept, it could only be Unclear, since nothing would check it. */
function noIncomeModel(): PolicyModel {
  const model = fixtureModel(['app', 'counter']);
  model.rules = model.rules
    .map((rule) => (rule.kind === 'eligibility'
      ? { ...rule, conditions: rule.conditions.filter((condition) => condition.field !== 'householdIncome') }
      : rule))
    .filter((rule) => rule.kind !== 'eligibility' || rule.conditions.length > 0);
  return model;
}

/** The fixture households across two states. */
function people(): Citizen[] {
  return fixtureCitizens().map((citizen, index) => ({
    ...citizen,
    facts: [...citizen.facts.filter((fact) => fact.key !== 'state'), { key: 'state', value: index % 2 ? 'SBH' : 'LBN', source: 'data' }],
  }));
}

describe('BUG-01: scenario coverage for a policy with no income rule', () => {
  it('fills a matrix from the run’s own dimensions where the fixed income × access map stayed empty', () => {
    const model = noIncomeModel();
    const citizens = people();
    const journeys = citizens.map((citizen) => runJourney(model, 1, citizen));
    // The old Situation Map: every citizen's income band reads null, so no cell fills.
    expect(situationCells(model, citizens, journeys).every((cell) => cell.count === 0)).toBe(true);

    const factors = scenarioFactors(model, citizens);
    expect(factors.map((factor) => factor.key)).not.toContain('incomeBand');
    const dimensions = defaultDimensions(factors)!;
    const matrix = scenarioMatrix(model, factors, dimensions, runCases(citizens, journeys))!;
    expect(matrix.cells.reduce((sum, cell) => sum + cell.count, 0)).toBe(citizens.length);
    expect(matrix.cells.some((cell) => cell.status === 'tested')).toBe(true);
  });

  it('picks an eligibility dimension down the side and an access dimension across when the rules give both', () => {
    const model = fixtureModel(['app', 'counter']);
    const factors = scenarioFactors(model, people());
    expect(defaultDimensions(factors)).toEqual(['incomeBand', 'appAccess']);
  });

  it('counts the same tested scenarios as the run’s saved coverage report', () => {
    const model = fixtureModel(['app', 'counter']);
    const citizens = people();
    const factors = scenarioFactors(model, citizens);
    const report = measureCoverage(factors, model, citizens);
    const cases = runCases(citizens, citizens.map((citizen) => runJourney(model, 1, citizen)));
    const [a, b] = defaultDimensions(factors)!;
    const matrix = scenarioMatrix(model, factors, [a, b], cases)!;
    const covered = matrix.cells.filter((cell) => cell.status === 'tested' || cell.status === 'inconclusive').length;
    const uncoveredHere = report.uncovered.filter((s) => (s.a.factor === a && s.b.factor === b) || (s.a.factor === b && s.b.factor === a)).length;
    const measurableHere = matrix.cells.filter((cell) => cell.status !== 'insufficient').length;
    expect(covered + uncoveredHere).toBe(measurableHere);
  });

  it('marks a level that cannot be measured as insufficient data, never as tested or not tested', () => {
    const model = fixtureModel(['app', 'counter']);
    const citizens = people();
    const factors = scenarioFactors(model, citizens);
    const matrix = scenarioMatrix(model, factors, ['incomeBand', 'appAccess'], runCases(citizens, citizens.map((c) => runJourney(model, 1, c))))!;
    expect(matrix.cells.filter((cell) => cell.column === 'unknown').every((cell) => cell.status === 'insufficient')).toBe(true);
  });

  it('lists scenarios by circumstance when the policy has only one dimension', () => {
    const model = fixtureModel(['app', 'counter']);
    const factors = scenarioFactors(model, people()).slice(0, 1);
    expect(defaultDimensions(factors)).toBeNull();
    const rows = levelTable(model, factors, runCases(people(), people().map((c) => runJourney(model, 1, c))));
    expect(rows.map((row) => row.level)).toEqual(factors[0]!.levels);
  });
});

describe('BUG-06: coverage categories and denominators', () => {
  it('keeps no-data scenarios out of the testable denominator and splits inconclusive ones from tested', () => {
    const report: CoverageReport = { total: 67, covered: 48, noData: 10, uncovered: Array.from({ length: 9 }, () => ({ a: { factor: 'appAccess', level: 'usable' }, b: { factor: 'state', level: 'SBH' } })) };
    expect(coverageSummary(report, 3)).toEqual({ total: 67, testable: 57, tested: 45, inconclusive: 3, notTested: 9, insufficient: 10 });
    const summary = coverageSummary(report, 0);
    expect(summary.tested + summary.inconclusive + summary.notTested + summary.insufficient).toBe(summary.total);
  });

  it('counts a scenario inconclusive only when every citizen in it was Unclear', () => {
    const model = fixtureModel(['app', 'counter']);
    const citizens = people();
    const factors = scenarioFactors(model, citizens);
    const unclear = citizens.map((citizen) => ({ citizen, journey: { ...runJourney(model, 1, citizen), outcome: 'unknown' as const } }));
    const clear = citizens.map((citizen) => ({ citizen, journey: runJourney(model, 1, citizen) }));
    expect(countInconclusive(model, factors, unclear)).toBe(measureCoverage(factors, model, citizens).covered);
    expect(countInconclusive(model, factors, clear)).toBeLessThan(countInconclusive(model, factors, unclear));
  });
});

describe('helpers', () => {
  it('reads the regions the citizens live in and the first income and age limits', () => {
    expect(statesOfCitizens(fixtureModel(['app']), people())).toEqual(['LBN', 'SBH']);
    expect(limitsOf(fixtureModel(['app'])).income).toBeTypeOf('number');
  });
});
