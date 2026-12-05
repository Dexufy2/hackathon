import { describe, it, expect } from 'vitest';
import type { Citizen, FactKey, FactValue } from '../types/citizen.js';
import type { Channel, Condition, PolicyRule } from '../types/policy.js';
import { evaluateEligibility, findRoute } from './rulesEngine.js';

type StepRule = Extract<PolicyRule, { kind: 'step' }>;

/** Builds a test citizen from a handful of facts. */
function person(facts: Partial<Record<FactKey, FactValue>>): Citizen {
  return {
    id: 'T1', name: 'Test', story: 'A test citizen.', origin: 'pairwise', round: 1, createdInVersion: 1,
    facts: Object.entries(facts).map(([key, value]) => ({ key: key as FactKey, value, source: 'assumed' as const })),
  };
}

/** Builds one eligibility category. */
function category(id: string, conditions: Condition[]): PolicyRule {
  return { id, clauseId: id.slice(1), quote: 'q', source: 'document', kind: 'eligibility', category: id, conditions };
}

/** Builds one step rule. */
function step(channels: Channel[], proxyAllowed: boolean | 'unknown' = false): StepRule {
  return { id: 'R10', clauseId: '10', quote: 'q', source: 'document', kind: 'step', stepName: 'acknowledge', order: 1, channels, proxyAllowed };
}

const income = (value: number): Condition => ({ field: 'householdIncome', op: '<', value });
const senior: Condition = { field: 'age', op: '>=', value: 60 };

describe('evaluateEligibility', () => {
  it('passes when there are no eligibility rules', () => {
    expect(evaluateEligibility([step(['app'])], person({}))).toEqual({ result: 'pass' });
  });
  it('treats missing or unknown income as unknown', () => {
    const rules = [category('R4', [income(4670)])];
    expect(evaluateEligibility(rules, person({}))).toEqual({ result: 'unknown', unknownFact: 'householdIncome' });
    expect(evaluateEligibility(rules, person({ householdIncome: 'unknown' }))).toEqual({ result: 'unknown', unknownFact: 'householdIncome' });
  });
  it('treats a value of the wrong type as unknown without throwing', () => {
    const rules = [category('R4', [income(4670)])];
    expect(evaluateEligibility(rules, person({ householdIncome: '3900' })).result).toBe('unknown');
    expect(evaluateEligibility(rules, person({ householdIncome: true })).result).toBe('unknown');
  });
  it('needs every condition in a category (AND)', () => {
    const rules = [category('R6', [income(5000), senior])];
    expect(evaluateEligibility(rules, person({ householdIncome: 4000, age: 65 })).result).toBe('pass');
    expect(evaluateEligibility(rules, person({ householdIncome: 4000, age: 45 })))
      .toEqual({ result: 'fail', failed: { ruleId: 'R6', clauseId: '6' } });
  });
  it('lets a definite fail beat an unknown inside a category', () => {
    const rules = [category('R6', [income(5000), senior])];
    expect(evaluateEligibility(rules, person({ householdIncome: 6000 })).result).toBe('fail');
    expect(evaluateEligibility(rules, person({ householdIncome: 4000 }))).toEqual({ result: 'unknown', unknownFact: 'age' });
  });
  it('needs any one category (OR), with a pass beating an unknown', () => {
    const rules = [category('R5', [income(2500)]), category('R6', [income(5000), senior])];
    expect(evaluateEligibility(rules, person({ householdIncome: 2000, age: 30 })).result).toBe('pass');
    expect(evaluateEligibility(rules, person({ householdIncome: 4000, age: 61 })).result).toBe('pass');
    expect(evaluateEligibility(rules, person({ householdIncome: 2000 })).result).toBe('pass');
    expect(evaluateEligibility(rules, person({ householdIncome: 4000 }))).toEqual({ result: 'unknown', unknownFact: 'age' });
    expect(evaluateEligibility(rules, person({ householdIncome: 4000, age: 30 })))
      .toEqual({ result: 'fail', failed: { ruleId: 'R5', clauseId: '5' } });
  });
  it('checks a householdType "in" condition', () => {
    const rules = [category('R4', [{ field: 'householdType', op: 'in', values: ['married', 'single_parent'] }])];
    expect(evaluateEligibility(rules, person({ householdType: 'single_parent' })).result).toBe('pass');
    expect(evaluateEligibility(rules, person({ householdType: 'single' })).result).toBe('fail');
    expect(evaluateEligibility(rules, person({ householdType: 'cousin' }))).toEqual({ result: 'unknown', unknownFact: 'householdType' });
    expect(evaluateEligibility(rules, person({}))).toEqual({ result: 'unknown', unknownFact: 'householdType' });
  });
  it('supports every numeric operator', () => {
    const at = (op: '<' | '<=' | '>' | '>=' | '==') => evaluateEligibility(
      [category('R4', [{ field: 'eligibleChildren', op, value: 2 }])], person({ eligibleChildren: 2 })).result;
    expect([at('<'), at('<='), at('>'), at('>='), at('==')]).toEqual(['fail', 'pass', 'fail', 'pass', 'pass']);
  });
});

describe('findRoute', () => {
  const noWay = { appAccess: 'not_usable', counterReachable: false, hasHelper: false };

  it('picks the first usable channel in the order the clause lists them', () => {
    const both = person({ appAccess: 'usable', counterReachable: true });
    expect(findRoute(step(['app', 'counter']), both)).toEqual({ result: 'pass', via: 'app' });
    expect(findRoute(step(['counter', 'app']), both)).toEqual({ result: 'pass', via: 'counter' });
  });
  it('prefers a usable channel over an earlier unknown one', () => {
    const c = person({ appAccess: 'unknown', counterReachable: true });
    expect(findRoute(step(['app', 'counter']), c)).toEqual({ result: 'pass', via: 'counter' });
  });
  it('ignores the facts of channels the clause does not list', () => {
    expect(findRoute(step(['counter']), person({ appAccess: 'unknown', counterReachable: false })).result).toBe('fail');
  });
  it('uses phone only when it is listed', () => {
    expect(findRoute(step(['app', 'phone']), person(noWay))).toEqual({ result: 'pass', via: 'phone' });
    expect(findRoute(step(['app']), person(noWay)).result).toBe('fail');
  });
  it('routes through a helper when proxy is allowed and the citizen has one', () => {
    const helped = person({ ...noWay, hasHelper: true });
    expect(findRoute(step(['app'], true), helped)).toEqual({ result: 'pass', via: 'agent' });
    expect(findRoute(step(['agent', 'app'], true), person({ appAccess: 'usable', hasHelper: true }))).toEqual({ result: 'pass', via: 'agent' });
    expect(findRoute(step(['app'], false), helped).result).toBe('fail');
    expect(findRoute(step(['app'], true), person(noWay)).result).toBe('fail');
  });
  it('reports a missing citizen fact as citizen_fact', () => {
    expect(findRoute(step(['app']), person({ appAccess: 'unknown' }))).toEqual({
      result: 'unknown', unknownCause: { kind: 'citizen_fact', factKey: 'appAccess', ruleId: 'R10', clauseId: '10' },
    });
    expect(findRoute(step(['counter']), person({})).unknownCause?.factKey).toBe('counterReachable');
    expect(findRoute(step(['app'], true), person({ appAccess: 'not_usable' })).unknownCause?.factKey).toBe('hasHelper');
  });
  it('reports an unclear proxy rule as policy_unclear only when the citizen has a helper', () => {
    const helped = person({ ...noWay, hasHelper: true });
    expect(findRoute(step(['app'], 'unknown'), helped)).toEqual({
      result: 'unknown', unknownCause: { kind: 'policy_unclear', ruleId: 'R10', clauseId: '10' },
    });
    expect(findRoute(step(['app'], 'unknown'), person(noWay)).result).toBe('fail');
  });
  it('treats an unknown helper as a missing fact even when the proxy rule is unclear', () => {
    const c = person({ appAccess: 'not_usable', counterReachable: false });
    expect(findRoute(step(['app'], 'unknown'), c).unknownCause).toEqual({ kind: 'citizen_fact', factKey: 'hasHelper', ruleId: 'R10', clauseId: '10' });
  });
  it('treats channel facts of the wrong type as unknown', () => {
    expect(findRoute(step(['counter']), person({ counterReachable: 'yes' })).unknownCause?.factKey).toBe('counterReachable');
    expect(findRoute(step(['app']), person({ appAccess: true })).unknownCause?.factKey).toBe('appAccess');
    expect(findRoute(step(['app']), person({ appAccess: 'maybe' })).result).toBe('unknown');
  });
  it('puts a missing citizen fact ahead of an unclear proxy rule', () => {
    const c = person({ appAccess: 'unknown', hasHelper: true });
    expect(findRoute(step(['app'], 'unknown'), c).unknownCause?.kind).toBe('citizen_fact');
  });
  it('fails when no channel works and nothing is unknown', () => {
    expect(findRoute(step(['app', 'counter']), person(noWay))).toEqual({ result: 'fail' });
  });
});
