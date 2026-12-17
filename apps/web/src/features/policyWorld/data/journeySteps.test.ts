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
    const steps = journeySteps(runJourney(fixtureModel(['app']), 1, bob!));
    expect(steps).toEqual([
      { label: expect.any(String), clauseRef: '4', result: 'pass', text: 'Household income RM3,900 is under the RM4,670 limit in clause 4' },
      { label: expect.any(String), clauseRef: '10', result: 'blocked', text: "Can't use the app and clause 10 allows no other way to acknowledge" },
    ]);
  });

  it('marks an open question as unclear', () => {
    const steps = journeySteps(skasJourney('CZ-R2-0001'));
    expect(steps.at(-1)).toMatchObject({ clauseRef: '9', result: 'unclear' });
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
