import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type PolicyModel } from '@civic/core';
import skasProject from '../../../../../api/fixtures/skas-2026/project.json';
import { amountInClause, benefitOf, journeySteps } from './journeySteps';

const skas = skasProject as unknown as { versions: { model: PolicyModel }[]; suite: Parameters<typeof runJourney>[2][] };
const skasV3 = skas.versions[2]!.model;

/** Runs one SKAS citizen through version 3. */
function skasJourney(id: string) {
  const citizen = skas.suite.find((candidate) => candidate.id === id);
  if (!citizen) throw new Error(`No citizen ${id}`);
  return runJourney(skasV3, 3, citizen);
}

describe('amountInClause', () => {
  it.each([
    ['married; monthly gross income RM5,000 or below; no age limit; amount RM1,100.', 1100],
    ['Category 1 Household: a household with a monthly gross household income below RM4,670 receives RM1,100.', 1100],
    ['Each eligible person is paid RM300 once.', 300],
    ['A grant of RM 2,500.50 is given.', 2500.5],
    ['Households earning RM5,000 and below are covered.', null],
    ['No money is named here.', null],
  ])('reads %j as %s', (text, amount) => {
    expect(amountInClause(text)).toBe(amount);
  });
});

describe('journeySteps', () => {
  it('keeps every engine step in order with its clause, result and plain sentence', () => {
    const [, bob] = fixtureCitizens();
    const steps = journeySteps(fixtureModel(['app']), runJourney(fixtureModel(['app']), 1, bob!));
    expect(steps).toEqual([
      { label: expect.any(String), clauseRef: '4', result: 'pass', text: 'Household income RM3,900 is under the RM4,670 limit in clause 4' },
      { label: expect.any(String), clauseRef: '10', result: 'blocked', text: "Can't use the app and clause 10 allows no other way to acknowledge" },
    ]);
  });

  it('identifies the exact stop where facts could not be checked', () => {
    const model = fixtureModel(['app']);
    const journey = runJourney(model, 1, fixtureCitizens()[0]!);
    const reason = { ruleId: 'R4', clauseId: '4', unchecked: ['Vehicle ownership'] };
    const assumed = journeySteps(model, { ...journey, assumed: reason });
    expect(assumed.map((step) => step.check)).toEqual(['assumed', undefined]);
    const unknown = journeySteps(model, { ...journey, unknownCause: { ...reason, kind: 'not_checkable' } });
    expect(unknown[0]?.check).toBe('not_checkable');
    expect(journeySteps(model, journey)[0]?.check).toBeUndefined();
  });

  it('marks an open question as unclear', () => {
    const steps = journeySteps(skasV3, skasJourney('CZ-R2-0001'));
    expect(steps.at(-1)).toMatchObject({ clauseRef: '9', result: 'unclear' });
  });
});

/** The fixture policy with a second coverage category: seniors aged 60 and above, any income, paid RM600. */
function twoCategoryModel(): PolicyModel {
  const model = fixtureModel(['app']);
  const quote = 'Category 2 Senior: aged 60 and above receives RM600';
  return {
    ...model,
    clauses: [...model.clauses, { id: '5', page: 1, text: `${quote}.` }],
    rules: [...model.rules, { id: 'R5', clauseId: '5', quote, source: 'document', kind: 'eligibility', category: 'Senior', conditions: [{ field: 'age', op: '>=', value: 60 }] }],
  };
}

/** Faridah with a high income and the given age, so only the senior category can cover her. */
function richFaridah(age: number) {
  const [faridah] = fixtureCitizens();
  const facts = faridah!.facts.map((fact) => (fact.key === 'householdIncome' ? { ...fact, value: 9000 } : fact));
  return { ...faridah!, facts: [...facts, { key: 'age' as const, value: age, source: 'assumed' as const }] };
}

describe('journeySteps with more than one coverage category', () => {
  it('drops a failed category when a later one covers the citizen, so the walk does not stop there', () => {
    const model = twoCategoryModel();
    const journey = runJourney(model, 1, richFaridah(65));
    expect(journey.steps.map((step) => [step.ruleId, step.result])).toEqual([['R4', 'fail'], ['R5', 'pass'], ['R10', 'pass']]);
    expect(journeySteps(model, journey).map((step) => [step.clauseRef, step.result])).toEqual([['5', 'pass'], ['10', 'pass']]);
    expect(benefitOf(model, journey)).toBe(600);
  });

  it('keeps only the first failure when no category covers the citizen', () => {
    const model = twoCategoryModel();
    const journey = runJourney(model, 1, richFaridah(40));
    expect(journey.outcome).toBe('excluded');
    expect(journeySteps(model, journey)).toEqual([
      { label: expect.any(String), clauseRef: '4', result: 'blocked', text: 'Household income RM9,000 is not under the RM4,670 limit in clause 4' },
    ]);
    expect(benefitOf(model, journey)).toBe(0);
  });
});

describe('benefitOf', () => {
  it('gives the amount of the category the citizen qualifies under', () => {
    expect(benefitOf(skasV3, skasJourney('CZ-0001'))).toBe(1100);
  });

  it('gives 0 to someone who cannot claim', () => {
    expect(benefitOf(skasV3, skasJourney('CZ-0002'))).toBe(0);
    expect(benefitOf(skasV3, skasJourney('CZ-0007'))).toBe(0);
  });

  it('reads the one stated amount from a single-category policy', () => {
    const [faridah, bob] = fixtureCitizens();
    const model = fixtureModel(['app']);
    expect(benefitOf(model, runJourney(model, 1, faridah!))).toBe(1100);
    expect(benefitOf(model, runJourney(model, 1, bob!))).toBe(0);
  });

  it('gives null when the policy states no amount', () => {
    const model = fixtureModel(['app']);
    const silent = { ...model, clauses: model.clauses.map((clause) => ({ ...clause, text: clause.text.replace(' receives RM1,100', '') })) };
    const [faridah, bob] = fixtureCitizens();
    expect(benefitOf(silent, runJourney(silent, 1, faridah!))).toBeNull();
    expect(benefitOf(silent, runJourney(silent, 1, bob!))).toBeNull();
  });
});
