import { describe, expect, it } from 'vitest';
import { ruleLine } from './ruleLines';

const BASE = { clauseId: '4', quote: 'quoted words', source: 'document' as const };

describe('ruleLine', () => {
  it('writes who qualifies in plain words, with ringgit and household types', () => {
    const line = ruleLine({
      ...BASE, id: 'R4', kind: 'eligibility', category: 'Household',
      conditions: [
        { field: 'householdIncome', op: '<=', value: 5000 },
        { field: 'age', op: '>=', value: 60 },
        { field: 'householdType', op: 'in', values: ['married', 'single_parent', 'widowed'] },
      ],
    });
    expect(line).toBe('Who qualifies (Household): household income RM5,000 or less, age 60 or more, household is Married, Single parent or Widowed.');
  });

  it('writes a rule everyone covered must meet, with citizenship and state names', () => {
    const line = ruleLine({
      ...BASE, id: 'R2', kind: 'eligibility', category: 'Sarawakian', requiredForAll: true,
      conditions: [{ field: 'citizenship', op: 'in', values: ['citizen'] }, { field: 'state', op: 'in', values: ['SWK', 'SBH'] }],
    });
    expect(line).toBe('Everyone covered must meet (Sarawakian): citizenship is Malaysian citizen, lives in Sarawak or Sabah.');
  });

  it('names the facts the app can\'t check for a category with no condition it can test, never an empty line', () => {
    const farmers = { ...BASE, id: 'R3b', kind: 'eligibility' as const, category: 'Smallholder', conditions: [] };
    expect(ruleLine({ ...farmers, unchecked: ['Registration with an agency or registry', 'Occupation'] }))
      .toBe("Who qualifies (Smallholder): only facts the app can't check (registration with an agency or registry, occupation).");
    expect(ruleLine(farmers)).toBe("Who qualifies (Smallholder): no condition the app can check.");
  });

  it('says whether people off the list can appeal', () => {
    expect(ruleLine({ ...BASE, id: 'R7', kind: 'list_required', appealAvailable: false })).toBe('Only people on the recipient list can claim. No appeal.');
    expect(ruleLine({ ...BASE, id: 'R7', kind: 'list_required', appealAvailable: 'unknown' })).toBe(
      'Only people on the recipient list can claim. Whether an appeal is allowed is unknown.',
    );
  });

  it('writes a step with its ways to complete it and whether someone else may do it', () => {
    const line = ruleLine({ ...BASE, id: 'R10', kind: 'step', stepName: 'Acknowledge the claim', order: 2, channels: ['app', 'counter'], proxyAllowed: false });
    expect(line).toBe('Step 2, Acknowledge the claim: in the app or at a counter. No one may do it for them.');
  });

  it('writes a deadline and what happens when it is missed', () => {
    expect(ruleLine({ ...BASE, id: 'R11', kind: 'deadline', stepName: 'Acknowledge the claim', lateOutcome: 'excluded' })).toBe(
      'Deadline for Acknowledge the claim: late means not covered by this policy.',
    );
  });
});
