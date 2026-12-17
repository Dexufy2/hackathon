import { describe, expect, it } from 'vitest';
import type { Citizen } from '../types/citizen.js';
import type { Clause, ClauseReading, PolicyRule } from '../types/policy.js';
import { askAboutNamedFacts, markUnchecked, noteUncheckable } from './readingSafetyNet.js';
import { evaluateEligibility } from './rulesEngine.js';
import { splitUnmodelled } from './unmodelledRules.js';

// Quotes and clause text copied from live Haiku readings of the three in-app sample policies.

type Eligibility = Extract<PolicyRule, { kind: 'eligibility' }>;

const nationalClause: Clause = {
  id: '2', page: 1,
  text: `2. ELIGIBILITY CRITERIA
Applicants must be Malaysian citizens residing in Malaysia whose gross monthly income is verified against
Inland Revenue Board (LHDN) and inter-agency federal databases [2]:
2. Senior Citizens Without a Spouse: Aged 60 years and above, without a spouse, with gross monthly
income of RM5,000 and below.
3. Single Individuals: Aged 21 to 59 years (or aged 19 to 59 years for registered Persons with Disabilities /
OKU) with gross monthly income of RM2,500 and below. Full-time students at public or private higher
learning institutions (IPTA/IPTS) are excluded from applying independently.`,
};

/** Builds an eligibility rule from a live quote. */
function eligibility(id: string, category: string, quote: string, conditions: Eligibility['conditions'], requiredForAll?: boolean): Eligibility {
  return { id, clauseId: '2', quote, source: 'document', kind: 'eligibility', category, conditions, ...(requiredForAll ? { requiredForAll } : {}) };
}

const allCitizens = eligibility('R2f', 'All applicants', 'Applicants must be Malaysian citizens residing in Malaysia',
  [{ field: 'citizenship', op: 'in', values: ['citizen'] }], true);
const senior = eligibility('R2c', 'Senior Citizen without Spouse',
  'Senior Citizens Without a Spouse: Aged 60 years and above, without a spouse, with gross monthly income of RM5,000 and below',
  [{ field: 'age', op: '>=', value: 60 }, { field: 'householdIncome', op: '<=', value: 5000 }]);
const single = eligibility('R2d', 'Single Individual',
  'Single Individuals: Aged 21 to 59 years (or aged 19 to 59 years for registered Persons with Disabilities / OKU) with gross monthly income of RM2,500 and below',
  [{ field: 'age', op: '>=', value: 21 }, { field: 'age', op: '<=', value: 59 }, { field: 'householdIncome', op: '<=', value: 2500 }]);
const disabledVariant = eligibility('R2e', 'Person with Disability', 'aged 19 to 59 years for registered Persons with Disabilities / OKU',
  [{ field: 'age', op: '>=', value: 19 }, { field: 'age', op: '<=', value: 59 }, { field: 'householdIncome', op: '<=', value: 2500 }]);

/** A citizen with the given facts, all from data. */
function person(facts: Record<string, string | number>): Citizen {
  return {
    id: 'c1', name: 'Test', isEdgeCase: false, edgeCaseReason: null,
    facts: Object.entries(facts).map(([key, value]) => ({ key, value, source: 'data' })),
  } as unknown as Citizen;
}

describe('uncheckable facts', () => {
  it('marks a category that needs a disability status, so a 19-year-old without one is never covered through it', () => {
    const marked = markUnchecked(disabledVariant) as Eligibility;
    expect(marked.unchecked).toEqual(['Disability (OKU) status']);
    const rules = [allCitizens, marked];
    const young = person({ citizenship: 'citizen', age: 19, householdIncome: 1500, householdType: 'single', state: 'SGR' });
    expect(evaluateEligibility(rules, young).result).toBe('unknown');
    expect(evaluateEligibility(rules, person({ citizenship: 'citizen', age: 19, householdIncome: 4000 })).result).toBe('fail');
  });

  it('never trusts an "unchecked" list the AI wrote: code decides it, and the AI words become not-modelled notes', () => {
    // Live Haiku put the bracketed disability variant and an identity-card status in "unchecked" itself.
    const fromAi = { ...single, unchecked: ['Registered Persons with Disabilities / OKU (aged 19 to 59 instead of 21 to 59)'] };
    const required = { ...allCitizens, unchecked: ['MyKad bearing the "K" status (Anak Sarawak)'] };
    expect(markUnchecked(fromAi)).toEqual(single);
    expect(markUnchecked(required)).toEqual(allCitizens);
    const reading: ClauseReading = { clauseId: '2', status: 'rule', plainSummary: 'Who is covered.', quotes: [], ruleIds: [] };
    const [noted] = noteUncheckable([reading], [required, fromAi], [nationalClause]);
    expect(noted?.notModelled).toEqual(['Disability (OKU) status', 'Student status', 'MyKad bearing the "K" status (Anak Sarawak)',
      'Registered Persons with Disabilities / OKU (aged 19 to 59 instead of 21 to 59)']);
  });

  it('only notes a disability variant written in brackets, and keeps the main category checkable', () => {
    expect(markUnchecked(single)).toEqual(single);
    const reading: ClauseReading = { clauseId: '2', status: 'rule', plainSummary: 'Who is covered.', quotes: [], ruleIds: [] };
    const [noted] = noteUncheckable([reading], [allCitizens, single], [nationalClause]);
    expect(noted?.notModelled).toEqual(['Disability (OKU) status', 'Student status']);
  });

  it('does not repeat a fact the reading already lists in its own words', () => {
    const reading: ClauseReading = {
      clauseId: '2', status: 'rule', plainSummary: 'Who is covered.', quotes: [], ruleIds: [],
      notModelled: ['registered Persons with Disabilities status'],
    };
    const [noted] = noteUncheckable([reading], [single], [nationalClause]);
    expect(noted?.notModelled).toEqual(['registered Persons with Disabilities status', 'Student status']);
  });

  it('keeps a category with no condition as unknown, and drops only a condition-less rule required of everyone', () => {
    const special = eligibility('R2x', 'Special ID holders', 'holders of the special identity card', []);
    const required = eligibility('R2y', 'All applicants', 'must hold the special identity card', [], true);
    const income = eligibility('R2z', 'Low income', 'earning RM2,500 and below', [{ field: 'householdIncome', op: '<=', value: 2500 }]);
    const split = splitUnmodelled([income, special, required]);
    expect(split.rules).toEqual([income, special]);
    expect(split.unmodelled).toEqual([special, required]);
    expect(evaluateEligibility(split.rules, person({ householdIncome: 4000 })).result).toBe('unknown');
    expect(evaluateEligibility([special], person({ householdIncome: 4000 })).result).toBe('unknown');
  });
});

describe('named facts no rule checks', () => {
  it('asks about "without a spouse" and "Single Individuals" when no household type is checked', () => {
    const questions = askAboutNamedFacts([nationalClause], [allCitizens, senior, single]);
    expect(questions.map((question) => question.text)).toEqual([
      'Clause 2\'s "Senior Citizen without Spouse" category says "Spouse", but our rule doesn\'t check household type. Which does it cover: married, single parent, widowed, divorced or single?',
      'Clause 2\'s "Single Individual" category says "Single", but our rule doesn\'t check household type. Which does it cover: married, single parent, widowed, divorced or single?',
    ]);
    expect(questions[0]?.proposedReading).toBe('Our "Senior Citizen without Spouse" rule lets in people whatever their household type.');
  });

  it('does not read "Senior Citizens" as a citizenship requirement', () => {
    const checked = { ...senior, conditions: [...senior.conditions, { field: 'householdType' as const, op: 'in' as const, values: ['single' as const, 'widowed' as const, 'divorced' as const] }] };
    expect(askAboutNamedFacts([], [checked])).toEqual([]);
  });

  it('asks whether a state limit carried by only some categories applies to everyone', () => {
    const peninsular = eligibility('R3a', 'Private Malaysian Diesel Vehicle Owner', 'Private Malaysian diesel vehicle owners in Peninsular Malaysia', [
      { field: 'citizenship', op: 'in', values: ['citizen'] }, { field: 'state', op: 'in', values: ['JHR', 'SGR'] }]);
    const farmers = eligibility('R3b', 'Small-scale Agricultural Producer', 'Small-scale farmers, livestock breeders, and commodity smallholders', [
      { field: 'citizenship', op: 'in', values: ['citizen'] }]);
    const questions = askAboutNamedFacts([], [{ ...peninsular, clauseId: '3' }, { ...farmers, clauseId: '3' }]);
    expect(questions).toEqual([{
      id: '', clauseId: '3',
      text: 'In clause 3, only "Private Malaysian Diesel Vehicle Owner" checks where people live (state). Does that limit apply to everyone covered?',
      proposedReading: 'Only "Private Malaysian Diesel Vehicle Owner" checks where people live (state); the other categories don\'t check it.',
    }]);
    expect((markUnchecked(farmers) as Eligibility).unchecked).toEqual(['Occupation']);
    expect((markUnchecked(peninsular) as Eligibility).unchecked).toEqual(['Vehicle ownership']);
  });

  it('asks about a state and citizenship a covering clause names when no rule checks them', () => {
    const clause: Clause = {
      id: '2', page: 2,
      text: '1. Sarawakian Status and Residency: The recipient must be a Malaysian citizen holding a MyKad bearing\nthe “K” status (Anak Sarawak) and residing at an address within the State of Sarawak.',
    };
    const household = eligibility('R2a', 'Household',
      'Married couples, or single parents/widows/widowers/divorcees with qualifying dependents, earning a gross monthly household income of RM5,000 and below',
      [{ field: 'householdType', op: 'in', values: ['married', 'single_parent', 'widowed', 'divorced'] }, { field: 'householdIncome', op: '<=', value: 5000 }]);
    expect(askAboutNamedFacts([clause], [household]).map((question) => question.text)).toEqual([
      'Clause 2 says "citizen", but no rule checks citizenship. Must everyone covered meet it, and how?',
      'Clause 2 says "Sarawak", but no rule checks where people live (state). Must everyone covered meet it, and how?',
    ]);
  });
});
