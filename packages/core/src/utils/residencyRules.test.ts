import { describe, expect, it } from 'vitest';
import type { Citizen, FactKey, FactValue, StateCode } from '../types/citizen.js';
import type { ClauseReading, PolicyModel, PolicyRule } from '../types/policy.js';
import { casesToCitizens } from './citizenFactory.js';
import { readCitizenship } from './factReader.js';
import { runJourney } from './journeyRunner.js';
import { evaluateEligibility } from './rulesEngine.js';
import { skasRun } from './skasRunFixture.js';
import { noteNotModelled, settleStatus, splitUnmodelled } from './unmodelledRules.js';

// SKAS clause 2 asks every recipient to be a Malaysian citizen living in Sarawak, on top of clause 3's income
// categories. The citizenship and state conditions, on a rule required of everyone, check exactly that; the K-status
// MyKad has no fact, so it is listed as not modelled.

const CLAUSE_2: PolicyRule = {
  id: 'R2a', clauseId: '2', source: 'document', kind: 'eligibility', category: 'Sarawakian citizen', requiredForAll: true,
  quote: 'The recipient must be a Malaysian citizen holding a MyKad bearing\nthe “K” status (Anak Sarawak) and residing at an address within the State of Sarawak.',
  conditions: [{ field: 'citizenship', op: 'in', values: ['citizen'] }, { field: 'state', op: 'in', values: ['SWK'] }],
};

/** SKAS version 1's clause 2 and 3 rules, with clause 2 read through the new conditions. */
function skasModel(): PolicyModel {
  const clause3 = skasRun.rulesV1.filter((rule) => rule.clauseId === '3');
  return { family: 'household_cash_aid', clauses: skasRun.clausesV1, readings: [], rules: [CLAUSE_2, ...clause3], questions: [] };
}

/** A married Sarawak household on RM3,000 who is a citizen, with the given facts changed. */
function household(changes: Partial<Record<FactKey, FactValue>> = {}): Citizen {
  const facts: Record<string, FactValue> = {
    state: 'SWK', householdIncome: 3000, age: 40, householdType: 'married', eligibleChildren: 1, citizenship: 'citizen', ...changes,
  };
  return {
    id: 'H', name: 'Test', story: '', origin: 'pairwise', round: 1, createdInVersion: 1,
    facts: Object.entries(facts).map(([key, value]) => ({ key: key as FactKey, value, source: 'assumed' as const })),
  };
}

describe('citizenship and state conditions on SKAS clauses 2 and 3', () => {
  it('covers a Sarawak citizen under the income limit', () => {
    expect(runJourney(skasModel(), 1, household()).steps.filter((step) => step.label.startsWith('Who is covered')).map((s) => s.result))
      .toEqual(['pass', 'pass']);
    expect(evaluateEligibility(skasModel().rules, household())).toEqual({ result: 'pass' });
  });

  it('excludes a non-citizen under RM5,000, naming clause 2', () => {
    const journey = runJourney(skasModel(), 1, household({ citizenship: 'non_citizen' }));
    expect(journey.outcome).toBe('excluded');
    expect(journey.steps.at(-1)).toMatchObject({
      label: 'Who is covered: Sarawakian citizen', result: 'fail', clauseId: '2',
      detail: 'Citizenship "not a Malaysian citizen" is not one of those listed in clause 2',
    });
    expect(evaluateEligibility(skasModel().rules, household({ citizenship: 'non_citizen' })).failed).toEqual({ ruleId: 'R2a', clauseId: '2' });
  });

  it('excludes a Sarawak citizen over the income limit, though clause 2 holds', () => {
    const journey = runJourney(skasModel(), 1, household({ householdIncome: 6000 }));
    expect(journey.outcome).toBe('excluded');
    expect(journey.steps[0]).toMatchObject({ clauseId: '2', result: 'pass' });
  });

  it('excludes a citizen living in Sabah as not covered, never blocked', () => {
    const journey = runJourney(skasModel(), 1, household({ state: 'SBH' }));
    expect(journey.outcome).toBe('excluded');
    expect(journey.steps.at(-1)?.detail).toBe('Their state "Sabah" is not one of those listed in clause 2');
  });

  it('leaves the outcome open when citizenship is not known', () => {
    const unknown = household();
    unknown.facts = unknown.facts.filter((fact) => fact.key !== 'citizenship');
    expect(runJourney(skasModel(), 1, unknown)).toMatchObject({ outcome: 'unknown', unknownCause: { factKey: 'citizenship', clauseId: '2' } });
  });
});

describe('readCitizenship', () => {
  it('reads the fact first, then a data profile from before the fact existed', () => {
    const profiled = household();
    profiled.facts = profiled.facts.filter((fact) => fact.key !== 'citizenship');
    expect(readCitizenship(household({ citizenship: 'non_citizen' }))).toBe('non_citizen');
    expect(readCitizenship(profiled)).toBe('unknown');
    profiled.profile = {
      sex: 'female', citizenship: 'non_citizen', ageBand: 'working_age', employmentStatus: 'employed', povertyStatus: 'none',
      belowMeanExpenditure: false, hasInternet: true, incomePercentile: 40,
    };
    expect(readCitizenship(profiled)).toBe('non_citizen');
  });
});

describe('test citizens', () => {
  it('are citizens by default, so a citizenship rule never stops a case that is about something else', () => {
    const [citizen] = casesToCitizens([{}] as never, skasModel(), { round: 1, version: 1, idPrefix: 'CZ', states: ['SWK'] });
    expect(citizen?.facts.find((fact) => fact.key === 'citizenship')).toEqual({ key: 'citizenship', value: 'citizen', source: 'assumed' });
    expect(citizen && runJourney(skasModel(), 1, citizen).steps[0]).toMatchObject({ clauseId: '2', result: 'pass' });
  });

  it('take each case\'s state when several states are chosen, so a Sabah case is not covered by a Sarawak-only rule', () => {
    const opts = { round: 1, version: 1, idPrefix: 'CZ', states: ['SWK', 'SBH'] satisfies StateCode[] };
    const [sarawak, sabah] = casesToCitizens([{ state: 'SWK' }, { state: 'SBH' }] as never, skasModel(), opts);
    expect(sabah?.facts.find((fact) => fact.key === 'state')).toEqual({ key: 'state', value: 'SBH', source: 'data' });
    expect(sabah && runJourney(skasModel(), 1, sabah).outcome).toBe('excluded');
    expect(sarawak && runJourney(skasModel(), 1, sarawak).steps[0]).toMatchObject({ clauseId: '2', result: 'pass' });
  });
});

describe('requirements no fact can check', () => {
  const reading: ClauseReading = { clauseId: '2', status: 'rule', plainSummary: 'Sarawakians on the STR list.', quotes: [], ruleIds: [] };

  it('keeps a category with no condition, so it can only be unknown, and lists it as not modelled (the SKAS clause 2 answer)', () => {
    const split = splitUnmodelled(skasRun.answersClause2.rules);
    expect(split.rules.map((rule) => rule.id)).toEqual(['R2a', 'R2b']);
    expect(split.unmodelled.map((rule) => rule.id)).toEqual(['R2a']);
  });

  it('lists each requirement once and settles a reading left with no rule as no rule, not unclear', () => {
    const noted = noteNotModelled(noteNotModelled(reading, ['K-status MyKad ']), ['K-status MyKad', '']);
    expect(noted.notModelled).toEqual(['K-status MyKad']);
    expect(settleStatus(noted, false)).toBe('no_rule');
    expect(settleStatus(reading, false)).toBe('unclear');
    expect(settleStatus(noted, true)).toBe('rule');
    expect(noteNotModelled(reading, [])).not.toHaveProperty('notModelled');
  });
});
