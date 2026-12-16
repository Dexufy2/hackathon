import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type AiCallResponse as AiCall, type Citizen, type Issue, type Journey, type PopulationImpact, type RunResponse as Run } from '@civic/core';
import { assumedLine, circumstanceOf, consequenceOf, filterRows, journeyRows, NO_FILTERS, stepsToList } from './citizenJourneys';
import {
  allHouseholdsUnclear, allJourneysUnclear, citizenMix, issueSummary, mostAffected, placesText, runCalls, runIssues, runStates, stopKind, summaryState,
  uncheckedFactsOf, unmodelledClauses,
} from './overviewFacts';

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

/** A journey with the given outcome; an Unclear one names the facts the app can't check, when given. */
function journeyOf(outcome: Journey['outcome'], unchecked?: string[]): Journey {
  const unknownCause = unchecked ? { unknownCause: { kind: 'not_checkable' as const, ruleId: 'R3', clauseId: '3', unchecked } } : {};
  return { citizenId: 'H1', version: 1, outcome, steps: [], ...unknownCause };
}

describe('a run that decided nothing', () => {
  it('counts a run as undecided only when it tested someone and every outcome is Unclear', () => {
    expect(allJourneysUnclear([journeyOf('unknown'), journeyOf('unknown')])).toBe(true);
    expect(allJourneysUnclear([journeyOf('unknown'), journeyOf('blocked')])).toBe(false);
    expect(allJourneysUnclear([])).toBe(false);
  });

  it('puts issues first, then a stopped run, then an undecided run, before a clean pass', () => {
    const unclear = { ...run('r', '2026-12-08T00:00:00.000Z'), journeys: [journeyOf('unknown')] };
    const decided = { ...unclear, journeys: [journeyOf('unknown'), journeyOf('excluded')] };
    expect(summaryState(unclear, 2)).toBe('issues');
    expect(summaryState({ ...unclear, status: 'incomplete' }, 0)).toBe('stopped');
    expect(summaryState(unclear, 0)).toBe('undecided');
    expect(summaryState(decided, 0)).toBe('clear');
  });

  it('names each fact the app cannot check once, in the order first seen', () => {
    const journeys = [journeyOf('unknown', ['Vehicle ownership', 'Occupation']), journeyOf('unknown', ['Occupation', 'Registration']), journeyOf('unknown')];
    expect(uncheckedFactsOf(journeys)).toEqual(['Vehicle ownership', 'Occupation', 'Registration']);
    expect(uncheckedFactsOf([journeyOf('unknown')])).toEqual([]);
  });

  it('counts an estimate as undecided only when no household can claim, is blocked or is not covered', () => {
    const count = (sampleCount: number) => ({ pct: sampleCount, households: sampleCount, sampleCount });
    const estimate = (decided: number, unclear: number) => ({
      overall: { eligible: count(decided), blocked: count(0), notCovered: count(0), unclear: count(unclear) },
    }) as PopulationImpact;
    expect(allHouseholdsUnclear(estimate(0, 100))).toBe(true);
    expect(allHouseholdsUnclear(estimate(1, 99))).toBe(false);
    expect(allHouseholdsUnclear(estimate(0, 0))).toBe(false);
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

describe('a journey assumed to qualify', () => {
  const assumed = { ruleId: 'R3a', clauseId: '3', unchecked: ['Vehicle ownership', 'Registration with an agency or registry'] };
  const blocked: Journey = { ...journeyOf('blocked'), assumed };

  it('says the citizen was assumed to qualify, and why, only when the journey records it', () => {
    expect(assumedLine(blocked)).toBe("Assumed they qualify under clause 3, because the app can't check vehicle ownership, registration with an agency or registry.");
    expect(assumedLine(journeyOf('blocked'))).toBeUndefined();
    const citizen = fixtureCitizens()[0]!;
    const [row] = journeyRows([{ citizen, journey: { ...blocked, citizenId: citizen.id } }], []);
    expect(row?.assumed).toBe(assumedLine(blocked));
  });

  it('leaves out the info step that records the assumption, and keeps every other step', () => {
    const note = { label: 'Assumed to qualify', clauseId: '3', ruleId: 'R3a', result: 'info' as const, detail: 'Went on as if they qualify' };
    const clauseNote = { label: 'Assumed to qualify', clauseId: '3', result: 'info' as const, detail: 'Went on as if they qualify' };
    const other = { label: 'Payment', clauseId: '5', result: 'info' as const, detail: 'Paid into a bank account' };
    const check = { label: 'Who is covered', clauseId: '3', ruleId: 'R3a', result: 'unknown' as const, detail: "The app can't check: Vehicle ownership" };
    expect(stepsToList({ ...blocked, steps: [check, note, clauseNote, other] })).toEqual([check, other]);
    expect(stepsToList({ ...journeyOf('blocked'), steps: [check, note, other] })).toEqual([check, note, other]);
  });

  it('adds no line for a journey left Unclear by the same facts, and keeps the engine’s own note in its steps', () => {
    const unclear: Journey = { ...journeyOf('unknown', assumed.unchecked), assumed };
    const note = { label: 'Assumed to qualify', clauseId: '3', ruleId: 'R3a', result: 'info' as const, detail: 'The app assumed they qualify' };
    expect(assumedLine(unclear)).toBeUndefined();
    expect(stepsToList({ ...unclear, steps: [note] })).toEqual([note]);
    const missingFact: Journey = { ...journeyOf('unknown'), unknownCause: { kind: 'citizen_fact', factKey: 'appAccess' }, assumed };
    expect(assumedLine(missingFact)).toBe(assumedLine(blocked));
  });

  it('does not claim a blocked citizen meets the conditions when they were only assumed to', () => {
    expect(consequenceOf(blocked)).toBe('If they qualify, they could still be unable to complete the claim.');
    expect(consequenceOf(journeyOf('blocked'))).toMatch(/despite meeting the eligibility conditions as modelled/);
    expect(consequenceOf(journeyOf('route_open'))).toBe('Could complete the claim under the current assumptions.');
  });
});
