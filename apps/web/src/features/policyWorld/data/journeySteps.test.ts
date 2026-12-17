import { describe, expect, it } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, skasRun, type Citizen, type PolicyModel, type PolicyRule } from '@civic/core';
import skasProject from '../../../../../api/fixtures/skas-2026/project.json';
import type { JourneyStep } from '../types';
import { amountInClause, amountInTable, benefitOf, categoryNames, collapseRepeats, journeySteps } from './journeySteps';
import { skasWorldData } from './skasWorldFixture';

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
    ['Each household receives a contribution of RM600 a year.', 600],
    ['Aid is RM300 per household, for households with an income of RM4,000 or below.', 300],
    ['Annual entitlement: RM375.', 375],
    ['Vouchers worth RM100 are given to each recipient.', 100],
    ['Bantuan sebanyak RM500 diberikan.', 500],
    ['The state set aside RM640 million for the programme.', null],
    ['Households with an income below RM4,670 receive aid.', null],
    ['Income of up to RM2,500 per household qualifies.', null],
  ])('reads %j as %s', (text, amount) => {
    expect(amountInClause(text)).toBe(amount);
  });
});

describe('journeySteps', () => {
  it('keeps every engine step in order with its clause, result and plain sentence', () => {
    const [, bob] = fixtureCitizens();
    const steps = journeySteps(fixtureModel(['app']), runJourney(fixtureModel(['app']), 1, bob!));
    expect(steps).toEqual([
      { label: expect.any(String), clauseRef: '4', result: 'pass', text: 'Household income RM3,900 is under the RM4,670 limit in clause 4', kind: 'category' },
      { label: expect.any(String), clauseRef: '10', result: 'blocked', text: "Can't use the app and clause 10 allows no other way to acknowledge", kind: 'step' },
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
      { label: expect.any(String), clauseRef: '4', result: 'blocked', text: 'Household income RM9,000 is not under the RM4,670 limit in clause 4', kind: 'category' },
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

/**
 * The in-app SKAS sample as the playtest account read it: the rates sit in a table in clause 3 ("Total Annual
 * Entitlement"), not in words, and a rule everyone must meet (citizen, living in Sarawak) comes before the categories.
 */
function skasSampleModel(): PolicyModel {
  const everyone: PolicyRule = {
    id: 'R2a', clauseId: '2', quote: 'The recipient must be a Malaysian citizen ... residing at an address within the State of Sarawak.',
    source: 'document', kind: 'eligibility', category: 'All recipients — citizen resident in Sarawak', requiredForAll: true,
    conditions: [{ field: 'citizenship', op: 'in', values: ['citizen'] }, { field: 'state', op: 'in', values: ['SWK'] }],
  };
  // R5a is the run's misread agent-only step that blocks everyone; version 2 dropped it.
  return { clauses: skasRun.clausesV1, rules: [everyone, ...skasRun.rulesV1.filter((rule) => rule.id !== 'R5a')] } as PolicyModel;
}

/** A Sarawak citizen with the given household facts, on the recipient list, who can use the app and acts in time. */
function sarawakian(householdType: string, income: number, age: number, eligibleChildren = 0): Citizen {
  const facts = Object.entries({
    citizenship: 'citizen', state: 'SWK', householdType, householdIncome: income, age, eligibleChildren,
    onRecipientList: true, appAccess: 'usable', counterReachable: true, hasHelper: false, actsOnDay: 'in_window',
  }).map(([key, value]) => ({ key, value, source: 'assumed' }));
  return { id: `SWK-${householdType}-${age}`, label: 'test', facts } as unknown as Citizen;
}

describe('amounts in a rates table (the SKAS sample)', () => {
  const clause3 = skasRun.clausesV1.find((clause) => clause.text.includes('Entitlement'))!.text;
  const names = ['Household', 'Senior Citizen', 'Single Individual'];

  it('reads each category row past its income cap', () => {
    expect(amountInClause(clause3)).toBeNull();
    expect(amountInTable(clause3, ['Household'], names)).toBe(1100);
    expect(amountInTable(clause3, ['Senior Citizen'], names)).toBe(600);
    expect(amountInTable(clause3, ['Single Individual'], names)).toBe(375);
    expect(amountInTable('Household Category: income of RM5,000 and below.', ['Household'], names)).toBeNull();
  });

  it('knows a category by its short name', () => {
    expect(categoryNames('Household - Married')).toEqual(['Household - Married', 'Household']);
    expect(categoryNames('Category 1 Household – married')).toEqual(['Category 1 Household – married', 'Category 1 Household', 'Household']);
    expect(categoryNames('Senior Citizen (Without Spouse)')).toEqual(['Senior Citizen (Without Spouse)', 'Senior Citizen']);
  });

  it('pays each citizen the amount of the category they qualify under, never the income cap', () => {
    const model = skasSampleModel();
    const pay = (citizen: Citizen) => benefitOf(model, runJourney(model, 1, citizen));
    expect(pay(sarawakian('married', 3200, 40))).toBe(1100);
    expect(pay(sarawakian('single', 1800, 30))).toBe(375);
    expect(pay(sarawakian('widowed', 2000, 70))).toBe(600);
    expect(pay(sarawakian('single', 4000, 30))).toBe(0);
  });

  it('tells the rule everyone must meet apart from the categories', () => {
    const model = skasSampleModel();
    const steps = journeySteps(model, runJourney(model, 1, sarawakian('married', 3200, 40)));
    expect(steps.slice(0, 2).map((step) => step.kind)).toEqual(['required', 'category']);
    expect(steps.map((step) => step.kind)).toContain('list');
  });
});

describe('collapseRepeats', () => {
  const step = (label: string, kind: JourneyStep['kind'], clauseRef: string, result: JourneyStep['result'], text: string): JourneyStep =>
    ({ label, kind, clauseRef, result, text });

  it('merges back-to-back checks at one building with one result into a single stop', () => {
    const merged = collapseRepeats([
      step('Recipient list', 'list', '3', 'pass', 'On the recipient list that clause 3 relies on'),
      step('Recipient list', 'list', '7', 'pass', 'On the recipient list that clause 7 relies on'),
      step('How to acknowledge', 'step', '10', 'pass', 'Can acknowledge in the app, as clause 10 allows'),
      step('Deadline to acknowledge', 'deadline', '10', 'pass', 'Acts in time to acknowledge before the deadline in clause 10'),
    ]);
    expect(merged).toEqual([
      step('Recipient list', 'list', '3, 7', 'pass', 'On the recipient list that clause 3 relies on\nOn the recipient list that clause 7 relies on'),
      step('How to acknowledge', 'step', '10', 'pass', 'Can acknowledge in the app, as clause 10 allows\nActs in time to acknowledge before the deadline in clause 10'),
    ]);
  });

  it('keeps a stop of its own for a different result, an appeal, or a different step', () => {
    const steps = [
      step('Recipient list', 'list', '3', 'pass', 'On the recipient list that clause 3 relies on'),
      step('Recipient list', 'list', '7', 'pass', 'Not on the recipient list, but clause 7 allows an appeal'),
      step('Recipient list', 'list', '8', 'unclear', "Whether they are on the recipient list is not known, so clause 8 can't be checked"),
      step('How to activate', 'step', '9', 'pass', 'Can activate in the app, as clause 9 allows'),
      step('Deadline to acknowledge', 'deadline', '10', 'pass', 'Acts in time to acknowledge before the deadline in clause 10'),
    ];
    expect(collapseRepeats(steps)).toEqual(steps);
  });

  it('leaves no SKAS walk with two stops in a row at the same check', () => {
    for (const citizen of skasWorldData.citizens) {
      for (const version of ['original', 'amended'] as const) {
        const steps = citizen.journey[version].steps;
        expect(collapseRepeats(steps), `${citizen.id} ${version}`).toEqual(steps);
        expect(steps.filter((item) => item.kind === 'list').length, `${citizen.id} ${version}`).toBeLessThanOrEqual(1);
      }
    }
  });
});
