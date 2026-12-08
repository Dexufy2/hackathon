import { describe, it, expect, expectTypeOf } from 'vitest';
import { z } from 'zod';
import { ClauseReadingSchema, PolicyRuleSchema, ReadingChunkSchema } from './policy.js';
import type { Clause, ClauseId, ClauseReading, Condition, PolicyModel, PolicyRule, Question } from './policy.js';
import type { Citizenship, HouseholdType, StateCode } from './citizen.js';

// The Task 2 contract, written out by hand. The inferred types must match it exactly (checked by tsc). Citizenship and
// state conditions, requiredForAll, unchecked and notModelled were added later, all optional or new branches, so saved projects parse.
type BriefCondition =
  | { field: 'householdIncome' | 'age' | 'eligibleChildren'; op: '<' | '<=' | '>' | '>=' | '=='; value: number }
  | { field: 'householdType'; op: 'in'; values: HouseholdType[] }
  | { field: 'citizenship'; op: 'in'; values: Citizenship[] }
  | { field: 'state'; op: 'in'; values: StateCode[] };
interface BriefRuleBase { id: string; clauseId: ClauseId; quote: string; source: 'document' | 'officer' }
type BriefPolicyRule =
  | (BriefRuleBase & { kind: 'eligibility'; category: string; conditions: BriefCondition[]; requiredForAll?: boolean; unchecked?: string[] })
  | (BriefRuleBase & { kind: 'list_required'; appealAvailable: boolean | 'unknown' })
  | (BriefRuleBase & { kind: 'step'; stepName: string; order: number; channels: ('app' | 'counter' | 'phone' | 'agent')[]; proxyAllowed: boolean | 'unknown' })
  | (BriefRuleBase & { kind: 'deadline'; stepName: string; lateOutcome: 'excluded' | 'unknown' });
interface BriefClause { id: ClauseId; text: string; page: number; heading?: string }
interface BriefClauseReading {
  clauseId: ClauseId; status: 'rule' | 'no_rule' | 'unclear'; plainSummary: string; quotes: string[]; ruleIds: string[];
  notModelled?: string[];
}
interface BriefQuestion {
  id: string; clauseId: ClauseId; text: string;
  proposedReading?: string;
  answer?: { kind: 'confirm' | 'clarify' | 'not_sure'; text?: string };
}
interface BriefPolicyModel {
  family: 'household_cash_aid';
  clauses: BriefClause[]; readings: BriefClauseReading[]; rules: BriefPolicyRule[]; questions: BriefQuestion[];
}

describe('policy schemas', () => {
  it('accepts a step rule and rejects an unknown channel', () => {
    const good = { id: 'R10', clauseId: '10', quote: 'must open the S Pay Global app', source: 'document',
                   kind: 'step', stepName: 'acknowledge', order: 1, channels: ['app'], proxyAllowed: false };
    expect(PolicyRuleSchema.safeParse(good).success).toBe(true);
    expect(PolicyRuleSchema.safeParse({ ...good, channels: ['fax'] }).success).toBe(false);
  });
  it('still parses a saved rule and reading from before citizenship, state and not-modelled requirements', () => {
    const rule = { id: 'R4', clauseId: '4', quote: 'income below RM5,000', source: 'document', kind: 'eligibility', category: 'Household',
                   conditions: [{ field: 'householdIncome', op: '<', value: 5000 }] };
    const reading = { clauseId: '4', status: 'rule', plainSummary: 'Income under RM5,000.', quotes: [], ruleIds: ['R4'] };
    expect(PolicyRuleSchema.safeParse(rule).success).toBe(true);
    expect(ClauseReadingSchema.safeParse(reading).success).toBe(true);
  });
  it('accepts citizenship and state conditions on a rule required of everyone, and rejects an unknown state', () => {
    const rule = { id: 'R2a', clauseId: '2', quote: 'residing in Sarawak', source: 'document', kind: 'eligibility', category: 'Sarawakian',
                   requiredForAll: true, conditions: [{ field: 'citizenship', op: 'in', values: ['citizen'] }, { field: 'state', op: 'in', values: ['SWK'] }] };
    expect(PolicyRuleSchema.safeParse(rule).success).toBe(true);
    expect(PolicyRuleSchema.safeParse({ ...rule, conditions: [{ field: 'state', op: 'in', values: ['XYZ'] }] }).success).toBe(false);
  });
  it('produces a JSON schema without $ref for the reading chunk', () => {
    const json = JSON.stringify(z.toJSONSchema(ReadingChunkSchema, { target: 'draft-07' }));
    expect(json.includes('$ref')).toBe(false);
  });
  it('infers types that match the Task 2 contract', () => {
    expectTypeOf<Condition>().branded.toEqualTypeOf<BriefCondition>();
    expectTypeOf<PolicyRule>().branded.toEqualTypeOf<BriefPolicyRule>();
    expectTypeOf<Clause>().branded.toEqualTypeOf<BriefClause>();
    expectTypeOf<ClauseReading>().branded.toEqualTypeOf<BriefClauseReading>();
    expectTypeOf<Question>().branded.toEqualTypeOf<BriefQuestion>();
    expectTypeOf<PolicyModel>().branded.toEqualTypeOf<BriefPolicyModel>();
  });
});
