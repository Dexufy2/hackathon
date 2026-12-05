import { describe, it, expect } from 'vitest';
import type { Citizen, FactKey, FactValue } from '../types/citizen.js';
import type { Condition, PolicyModel, PolicyRule } from '../types/policy.js';
import { buildFactorCatalogue, levelOf, listSituations, measureCoverage } from './coverage.js';
import { fixtureCitizens, fixtureModel } from './testFixtures.js';

/** Builds a test citizen from a handful of facts. */
function person(facts: Partial<Record<FactKey, FactValue>>): Citizen {
  return {
    id: 'T1', name: 'Test', story: 'A test citizen.', origin: 'pairwise', round: 1, createdInVersion: 1,
    facts: Object.entries(facts).map(([key, value]) => ({ key: key as FactKey, value, source: 'assumed' as const })),
  };
}

/** The app-only fixture model with its eligibility conditions replaced. */
function withConditions(...conditions: Condition[]): PolicyModel {
  const model = fixtureModel(['app']);
  model.rules = model.rules.map(rule => (rule.kind === 'eligibility' ? { ...rule, conditions } : rule));
  return model;
}

/** The app-only fixture model with extra rules added. */
function modelWith(...rules: PolicyRule[]): PolicyModel {
  const model = fixtureModel(['app']);
  model.rules.push(...rules);
  return model;
}

const listRule: PolicyRule = { id: 'R5', clauseId: '5', quote: 'q', source: 'document', kind: 'list_required', appealAvailable: false };
const deadlineRule: PolicyRule = { id: 'R11', clauseId: '11', quote: 'q', source: 'document', kind: 'deadline', stepName: 'acknowledge', lateOutcome: 'excluded' };
const helperStep: PolicyRule = { id: 'R12', clauseId: '12', quote: 'q', source: 'document', kind: 'step', stepName: 'collect', order: 2, channels: ['counter'], proxyAllowed: 'unknown' };

const keysOf = (model: PolicyModel, states: Parameters<typeof buildFactorCatalogue>[1]) =>
  buildFactorCatalogue(model, states).map(f => f.key);

describe('buildFactorCatalogue', () => {
  it('counts situations as level pairs', () => {
    const cat = buildFactorCatalogue(fixtureModel(['app']), ['SWK']);
    expect(cat.map(f => f.key)).toEqual(['incomeBand', 'appAccess', 'counterReachable']);
    expect(listSituations(cat)).toHaveLength(3 * 3 + 3 * 2 + 3 * 2);
  });

  it('gives each factor its levels, and marks only appAccess=unknown as not measurable', () => {
    expect(buildFactorCatalogue(fixtureModel(['app']), ['SWK'])).toEqual([
      { key: 'incomeBand', levels: ['below', 'at', 'above'], measurable: { below: true, at: true, above: true } },
      { key: 'appAccess', levels: ['usable', 'not_usable', 'unknown'], measurable: { usable: true, not_usable: true, unknown: false } },
      { key: 'counterReachable', levels: ['true', 'false'], measurable: { true: true, false: true } },
    ]);
  });

  it('leaves out appAccess when no step allows the app, but always keeps counterReachable', () => {
    expect(keysOf(fixtureModel(['counter']), ['SWK'])).toEqual(['incomeBand', 'counterReachable']);
    expect(keysOf({ ...fixtureModel(['app']), rules: [] }, ['SWK'])).toEqual(['counterReachable']);
  });

  it('adds ageBand only when an age condition exists', () => {
    const model = withConditions({ field: 'householdIncome', op: '<', value: 4670 }, { field: 'age', op: '>=', value: 60 });
    expect(keysOf(model, ['SWK'])).toEqual(['incomeBand', 'ageBand', 'appAccess', 'counterReachable']);
  });

  it('adds hasHelper when any step does not rule out a helper', () => {
    expect(keysOf(modelWith(helperStep), ['SWK'])).toContain('hasHelper');
    const proxyTrue: PolicyRule = { ...helperStep, proxyAllowed: true };
    expect(keysOf(modelWith(proxyTrue), ['SWK'])).toContain('hasHelper');
    expect(keysOf(fixtureModel(['app']), ['SWK'])).not.toContain('hasHelper');
  });

  it('adds onRecipientList with a list_required rule and actsOnDay with a deadline rule', () => {
    expect(keysOf(modelWith(listRule), ['SWK'])).toEqual(['incomeBand', 'appAccess', 'counterReachable', 'onRecipientList']);
    expect(keysOf(modelWith(deadlineRule), ['SWK'])).toEqual(['incomeBand', 'appAccess', 'counterReachable', 'actsOnDay']);
  });

  it('adds state only when two or more different states are selected', () => {
    expect(keysOf(fixtureModel(['app']), ['SWK'])).not.toContain('state');
    expect(keysOf(fixtureModel(['app']), ['SWK', 'SWK'])).not.toContain('state');
    const cat = buildFactorCatalogue(fixtureModel(['app']), ['SWK', 'SBH']);
    expect(cat.at(-1)).toEqual({ key: 'state', levels: ['SWK', 'SBH'], measurable: { SWK: true, SBH: true } });
  });

  it('keeps the fixed factor order when every factor applies', () => {
    const model = withConditions({ field: 'householdIncome', op: '<', value: 4670 }, { field: 'age', op: '>=', value: 60 });
    model.rules.push(deadlineRule, helperStep, listRule);
    expect(keysOf(model, ['SBH', 'SWK'])).toEqual([
      'incomeBand', 'ageBand', 'appAccess', 'counterReachable', 'hasHelper', 'onRecipientList', 'actsOnDay', 'state',
    ]);
  });
});

describe('levelOf', () => {
  it.each(['<', '<='] as const)('places income below, at or above the limit for %s', op => {
    const model = withConditions({ field: 'householdIncome', op, value: 4670 });
    expect(levelOf('incomeBand', model, person({ householdIncome: 3900 }))).toBe('below');
    expect(levelOf('incomeBand', model, person({ householdIncome: 4669 }))).toBe('below');
    expect(levelOf('incomeBand', model, person({ householdIncome: 4670 }))).toBe('at');
    expect(levelOf('incomeBand', model, person({ householdIncome: 4671 }))).toBe('above');
  });

  it.each(['>', '>='] as const)('places income by position against the limit for %s too', op => {
    const model = withConditions({ field: 'householdIncome', op, value: 1000 });
    expect(levelOf('incomeBand', model, person({ householdIncome: 999 }))).toBe('below');
    expect(levelOf('incomeBand', model, person({ householdIncome: 1000 }))).toBe('at');
    expect(levelOf('incomeBand', model, person({ householdIncome: 1001 }))).toBe('above');
  });

  it('uses the first income condition and gives null when income is missing, unknown or has no rule', () => {
    const model = withConditions({ field: 'householdIncome', op: '<', value: 4670 }, { field: 'householdIncome', op: '<', value: 2000 });
    expect(levelOf('incomeBand', model, person({ householdIncome: 3000 }))).toBe('below');
    expect(levelOf('incomeBand', model, person({}))).toBeNull();
    expect(levelOf('incomeBand', model, person({ householdIncome: 'unknown' }))).toBeNull();
    expect(levelOf('incomeBand', model, person({ householdIncome: '3000' }))).toBeNull();
    expect(levelOf('incomeBand', { ...model, rules: [] }, person({ householdIncome: 3000 }))).toBeNull();
  });

  it('places age against the first age condition', () => {
    const model = withConditions({ field: 'age', op: '>=', value: 60 });
    expect(levelOf('ageBand', model, person({ age: 55 }))).toBe('below');
    expect(levelOf('ageBand', model, person({ age: 60 }))).toBe('at');
    expect(levelOf('ageBand', model, person({ age: 61 }))).toBe('above');
    expect(levelOf('ageBand', model, person({}))).toBeNull();
  });

  it('reads app access, with anything unreadable as the unknown level', () => {
    const model = fixtureModel(['app']);
    expect(levelOf('appAccess', model, person({ appAccess: 'usable' }))).toBe('usable');
    expect(levelOf('appAccess', model, person({ appAccess: 'not_usable' }))).toBe('not_usable');
    expect(levelOf('appAccess', model, person({ appAccess: 'unknown' }))).toBe('unknown');
    expect(levelOf('appAccess', model, person({}))).toBe('unknown');
  });

  it('reads yes/no facts as "true" or "false", and null when they cannot be read', () => {
    const model = fixtureModel(['app']);
    expect(levelOf('counterReachable', model, person({ counterReachable: false }))).toBe('false');
    expect(levelOf('hasHelper', model, person({ hasHelper: true }))).toBe('true');
    expect(levelOf('onRecipientList', model, person({ onRecipientList: true }))).toBe('true');
    expect(levelOf('counterReachable', model, person({ counterReachable: 'unknown' }))).toBeNull();
    expect(levelOf('hasHelper', model, person({ hasHelper: 'yes' }))).toBeNull();
    expect(levelOf('onRecipientList', model, person({}))).toBeNull();
  });

  it('reads the day a citizen acts and their state, and null when they cannot be read', () => {
    const model = fixtureModel(['app']);
    expect(levelOf('actsOnDay', model, person({ actsOnDay: 'after_deadline' }))).toBe('after_deadline');
    expect(levelOf('actsOnDay', model, person({ actsOnDay: 'unknown' }))).toBeNull();
    expect(levelOf('state', model, person({ state: 'SBH' }))).toBe('SBH');
    expect(levelOf('state', model, person({ state: 'Sabah' }))).toBeNull();
  });
});

describe('measureCoverage', () => {
  it('reports coverage from the Appendix A citizens', () => {
    const r = measureCoverage(buildFactorCatalogue(fixtureModel(['app']), ['SWK']), fixtureModel(['app']), fixtureCitizens());
    expect(r.total).toBe(21);
    expect(r.noData).toBe(5);            // the 5 pairs that include appAccess=unknown
    expect(r.covered + r.uncovered.length + r.noData).toBe(21);
  });

  it('lists the uncovered situations in situation order, and never counts a no-data pair (H4 exercises two)', () => {
    const r = measureCoverage(buildFactorCatalogue(fixtureModel(['app']), ['SWK']), fixtureModel(['app']), fixtureCitizens());
    expect(r.covered).toBe(12);
    expect(r.uncovered).toEqual([
      { a: { factor: 'incomeBand', level: 'at' }, b: { factor: 'appAccess', level: 'not_usable' } },
      { a: { factor: 'incomeBand', level: 'above' }, b: { factor: 'appAccess', level: 'usable' } },
      { a: { factor: 'incomeBand', level: 'at' }, b: { factor: 'counterReachable', level: 'false' } },
      { a: { factor: 'incomeBand', level: 'above' }, b: { factor: 'counterReachable', level: 'false' } },
    ]);
  });

  it('counts nothing as covered with no citizens', () => {
    const r = measureCoverage(buildFactorCatalogue(fixtureModel(['app']), ['SWK']), fixtureModel(['app']), []);
    expect(r).toMatchObject({ total: 21, covered: 0, noData: 5 });
    expect(r.uncovered).toHaveLength(16);
  });
});
