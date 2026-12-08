import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type AiCallResponse as AiCall, type Citizen, type Issue, type Journey, type PopulationImpact, type RunResponse as Run } from '@civic/core';
import { circumstanceOf, filterRows, journeyRows, NO_FILTERS } from './citizenJourneys';
import { citizenMix, issueSummary, mostAffected, placesText, runCalls, runIssues, runStates, stopKind, unmodelledClauses } from './overviewFacts';

const MODEL = fixtureModel(['app']);

/** A saved run starting at the given time. */
function run(id: string, startedAt: string): Run {
  return { id, version: 1, status: 'done', rounds: 1, journeys: [], coverage: { total: 0, covered: 0, noData: 0, uncovered: [] }, stopReason: '', startedAt };
}

/** An AI call of the given purpose at the given time. */
function call(id: string, purpose: string, at: string): AiCall {
  return { id, purpose, modelId: 'global.amazon.nova-2-lite-v1:0', inputTokens: 1, outputTokens: 1, latencyMs: 1, output: null, at };
}

/** An issue with the given witnesses. */
function issue(id: string, witnessIds: string[], change: Partial<Issue> = {}): Issue {
  return {
    id, key: id, kind: 'no_route', severity: 'critical', type: 'confirmed', title: id, clauseId: '10', witnessIds, firstSeenVersion: 1,
    status: 'new', history: [], ...change,
  };
}

describe('BUG-05: citizen counts across adaptive rounds', () => {
  it('counts 100 round-1 profiles and 12 AI edge cases in each of rounds 2 and 3 as 124 unique citizens', () => {
    const base = fixtureCitizens()[0]!;
    const make = (round: number, count: number, prefix: string, origin: Citizen['origin']) => Array.from({ length: count }, (_, i) => ({
      ...base, id: `${prefix}-${String(i + 1).padStart(4, '0')}`, round, origin,
    }));
    const citizens = [...make(1, 100, 'CZ-SBH', 'stratified'), ...make(2, 12, 'CZ-R2', 'architect'), ...make(3, 12, 'CZ-R3', 'architect')];
    const cases = citizens.map((citizen) => ({ citizen, journey: runJourney(MODEL, 1, citizen) }));
    expect(new Set(citizens.map((citizen) => citizen.id)).size).toBe(124);
    expect(citizenMix(cases)).toMatchObject({ total: 124, proposed: 24, byRound: [{ round: 1, count: 100 }, { round: 2, count: 12 }, { round: 3, count: 12 }] });
  });
});

describe('overview facts', () => {
  it('counts the issues the run’s version saw, fixed since or not, so found = open + fixed', () => {
    const issues = [
      issue('A', ['H1'], { history: [{ version: 1, status: 'new' }] }),
      issue('B', [], { type: 'judgement', status: 'fixed', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }] }),
      issue('C', [], { kind: 'wording', severity: 'low', history: [{ version: 1, status: 'new' }] }),
      issue('D', ['H2'], { firstSeenVersion: 2, history: [{ version: 2, status: 'new' }] }),
    ];
    const seen = runIssues(issues, 1, true);
    expect(seen.map((item) => item.id)).toEqual(['A', 'B', 'C']);
    expect(issueSummary(seen)).toEqual({ found: 3, open: 2, fixed: 1, critical: 2, criticalOpen: 1, judgement: 1, confirmed: 2 });
    expect(runIssues(issues, 1, false)).toEqual([]);
  });

  it('keeps one run’s test-run AI calls only, from its start to the next run', () => {
    const runs = [run('run-1', '2026-12-08T01:00:00.000Z'), run('run-2', '2026-12-08T02:00:00.000Z')];
    const aiLog = [
      call('a', 'citizen simulation', '2026-12-08T01:00:05.000Z'),
      call('b', 'policy reading', '2026-12-08T01:00:06.000Z'),
      call('c', 'test architect', '2026-12-08T02:00:10.000Z'),
      call('d', 'citizen judgement', '2026-12-08T00:59:00.000Z'),
    ];
    expect(runCalls(runs[0]!, { aiLog, runs }).map((entry) => entry.id)).toEqual(['a']);
    expect(runCalls(runs[1]!, { aiLog, runs }).map((entry) => entry.id)).toEqual(['c']);
  });

  it('ranks groups by blocked share and drops empty ones', () => {
    const group = (key: string, blocked: number, sampleSize = 10) => ({
      key, label: key, labelBm: key, sampleSize, projectedHouseholds: 1,
      outcomes: { eligible: { pct: 0, households: 0, sampleCount: 0 }, blocked: { pct: blocked, households: 0, sampleCount: 0 }, notCovered: { pct: 0, households: 0, sampleCount: 0 }, unclear: { pct: 0, households: 0, sampleCount: 0 } },
    });
    const impact = { vulnerableGroups: [group('senior', 27), group('no_internet', 49), group('unemployed', 90, 0)] } as unknown as PopulationImpact;
    expect(mostAffected(impact).map((entry) => entry.key)).toEqual(['no_internet', 'senior']);
  });

  it('lists clauses the reading left unclear with no rule as not modelled', () => {
    const model = { ...MODEL, readings: [...MODEL.readings, { clauseId: '2', status: 'unclear' as const, plainSummary: 'Must be a citizen.', quotes: [], ruleIds: [] }] };
    expect(unmodelledClauses(model)).toContainEqual({ clauseId: '2', summary: 'Must be a citizen.' });
  });

  it('lists each requirement a reading marked not modelled, even beside a rule', () => {
    const reading = { clauseId: '2', status: 'rule' as const, plainSummary: 'Sarawakians.', quotes: [], ruleIds: ['R2'], notModelled: ['K-status MyKad', 'STR proof'] };
    expect(unmodelledClauses({ ...MODEL, readings: [reading] })).toEqual([
      { clauseId: '2', summary: 'K-status MyKad' }, { clauseId: '2', summary: 'STR proof' },
    ]);
  });

  it('names places and the run’s regions from the estimate first', () => {
    expect(placesText(['SBH', 'SWK', 'LBN'])).toBe('Sabah, Sarawak and Labuan');
    expect(runStates(undefined, [], { population: { mode: 'public', states: ['SBH'] } })).toEqual(['SBH']);
    expect(runStates({ ...run('r', '2026-12-08T00:00:00.000Z'), populationImpact: { statesIncluded: ['SWK'] } as PopulationImpact }, ['SBH'], {})).toEqual(['SWK']);
  });

  it('tells a cancelled run from a budget stop', () => {
    expect(stopKind('Cancelled')).toBe('cancelled');
    expect(stopKind('Cost limit reached')).toBe('budget');
    expect(stopKind('The AI service is busy. Partial results are saved.')).toBe('other');
  });
});

describe('citizen journey rows', () => {
  it('says what decided each journey and finds rows by name, ID or circumstance', () => {
    const citizens = fixtureCitizens();
    const cases = citizens.map((citizen) => ({ citizen, journey: runJourney(MODEL, 1, citizen) }));
    const blocked = cases.find(({ journey }) => journey.outcome === 'blocked')!;
    const rows = journeyRows(cases, [issue('CZ-001', [blocked.citizen.id])]);
    const row = rows.find((entry) => entry.citizen.id === blocked.citizen.id)!;
    expect(row.issue?.id).toBe('CZ-001');
    expect(row.circumstance).toBe(circumstanceOf(blocked.citizen, blocked.journey));
    expect(filterRows(rows, { ...NO_FILTERS, query: blocked.citizen.id.toLowerCase() })).toHaveLength(1);
    expect(filterRows(rows, { ...NO_FILTERS, outcome: 'blocked' }).every((entry) => entry.journey.outcome === 'blocked')).toBe(true);
  });

  it('names a missing fact for an unclear journey', () => {
    const citizen = fixtureCitizens()[0]!;
    const journey: Journey = { citizenId: citizen.id, version: 1, outcome: 'unknown', steps: [], unknownCause: { kind: 'citizen_fact', factKey: 'age' } };
    expect(circumstanceOf(citizen, journey)).toBe('Age not known');
  });

  it('names what the app cannot check, not unclear wording, for an Unclear journey behind an uncheckable fact', () => {
    const citizen = fixtureCitizens()[0]!;
    const unknownCause = { kind: 'not_checkable' as const, ruleId: 'R3', clauseId: '3', unchecked: ['Vehicle ownership'] };
    const journey: Journey = { citizenId: citizen.id, version: 1, outcome: 'unknown', steps: [], unknownCause };
    expect(circumstanceOf(citizen, journey)).toBe("The app can't check: Vehicle ownership");
  });
});
