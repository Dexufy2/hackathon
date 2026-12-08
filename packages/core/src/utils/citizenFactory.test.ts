import { describe, it, expect } from 'vitest';
import type { Citizen, FactKey, FactValue } from '../types/citizen.js';
import { CitizenSchema } from '../types/citizen.js';
import type { FactorKey } from '../types/coverage.js';
import type { PolicyModel } from '../types/policy.js';
import { casesToCitizens, describeCitizen } from './citizenFactory.js';
import { buildFactorCatalogue, levelOf, measureCoverage } from './coverage.js';
import { runJourney } from './journeyRunner.js';
import { pickName } from './malaysianNames.js';
import { generatePairwise } from './pairwise.js';
import { fixtureModel } from './testFixtures.js';

type Case = Record<FactorKey, string>;
const OPTS = { round: 1, version: 1, idPrefix: 'CZ-SWK' };
const FORBIDDEN = /vulnerab|regression|adversarial|ineligible/i;

/** Builds a test citizen from a handful of facts. */
function person(facts: Partial<Record<FactKey, FactValue>>): Citizen {
  return {
    id: 'T1', name: 'Test', story: 'A test citizen.', origin: 'pairwise', round: 1, createdInVersion: 1,
    facts: Object.entries(facts).map(([key, value]) => ({ key: key as FactKey, value, source: 'assumed' as const })),
  };
}

/** A policy where every factor applies: income and age limits, a household type, children, a list, app or counter, a helper, a deadline. */
function richModel(): PolicyModel {
  const model = fixtureModel(['app', 'counter']);
  model.rules = [
    { id: 'R4', clauseId: '4', quote: 'q', source: 'document', kind: 'eligibility', category: 'Senior household', conditions: [
      { field: 'householdIncome', op: '<', value: 4670 }, { field: 'age', op: '>=', value: 60 },
      { field: 'householdType', op: 'in', values: ['widowed', 'single'] }, { field: 'eligibleChildren', op: '>=', value: 1 },
    ] },
    { id: 'R5', clauseId: '5', quote: 'q', source: 'document', kind: 'list_required', appealAvailable: false },
    { id: 'R10', clauseId: '10', quote: 'q', source: 'document', kind: 'step', stepName: 'acknowledge', order: 1, channels: ['app', 'counter'], proxyAllowed: true },
    { id: 'R11', clauseId: '11', quote: 'q', source: 'document', kind: 'deadline', stepName: 'acknowledge', lateOutcome: 'excluded' },
  ];
  return model;
}

/** Turns one case into one citizen. */
function oneCitizen(kase: Partial<Case>, model: PolicyModel, opts: Parameters<typeof casesToCitizens>[2] = OPTS): Citizen {
  const [citizen] = casesToCitizens([kase as Case], model, opts);
  if (!citizen) throw new Error('casesToCitizens returned no citizen');
  return citizen;
}

/** Finds one fact of a citizen. */
const factOf = (citizen: Citizen, key: FactKey) => citizen.facts.find(f => f.key === key);

describe('casesToCitizens', () => {
  it('turns cases into labelled citizens', () => {
    const [c] = casesToCitizens([{ incomeBand: 'at', appAccess: 'not_usable', counterReachable: 'false' } as Record<FactorKey, string>], fixtureModel(['app']), { round: 1, version: 1, idPrefix: 'CZ-SWK' });
    expect(c?.facts.find(f => f.key === 'householdIncome')?.value).toBe(4670);
    expect(describeCitizen(c!)).toEqual(expect.arrayContaining(["Can't use the app", "Can't reach a counter"]));
  });

  it('turns income levels into amounts: limit - 770 rounded to tens, the limit, limit + 1', () => {
    const incomeFor = (incomeBand: string) => factOf(oneCitizen({ incomeBand }, fixtureModel(['app'])), 'householdIncome')?.value;
    expect([incomeFor('below'), incomeFor('at'), incomeFor('above')]).toEqual([3900, 4670, 4671]);
    const odd = fixtureModel(['app']);
    odd.rules = [{ id: 'R4', clauseId: '4', quote: 'q', source: 'document', kind: 'eligibility', category: 'H', conditions: [{ field: 'householdIncome', op: '<=', value: 2504 }] }];
    expect(factOf(oneCitizen({ incomeBand: 'below' }, odd), 'householdIncome')?.value).toBe(1730);
  });

  it('turns age levels into ages just around the limit', () => {
    const ageFor = (ageBand: string) => factOf(oneCitizen({ ageBand }, richModel()), 'age')?.value;
    expect([ageFor('below'), ageFor('at'), ageFor('above')]).toEqual([55, 60, 61]);
  });

  it('numbers ids in case order and stamps origin, round, version and a name', () => {
    const rows = generatePairwise(buildFactorCatalogue(fixtureModel(['app']), ['SWK']));
    const citizens = casesToCitizens(rows, fixtureModel(['app']), { round: 2, version: 3, idPrefix: 'CZ-SWK' });
    expect(citizens.map(c => c.id).slice(0, 3)).toEqual(['CZ-SWK-0001', 'CZ-SWK-0002', 'CZ-SWK-0003']);
    expect(citizens).toHaveLength(rows.length);
    citizens.forEach((c, i) => {
      expect(CitizenSchema.parse(c)).toEqual(c);
      expect(c).toMatchObject({ origin: 'pairwise', round: 2, createdInVersion: 3, name: pickName(i).name });
    });
  });

  it('marks every fact assumed, except state and any unknown value', () => {
    const c = oneCitizen({ incomeBand: 'below', appAccess: 'unknown', counterReachable: 'true' }, fixtureModel(['app']), { ...OPTS, states: ['SWK'] });
    expect(c.facts.map(f => f.key)).toEqual([
      'state', 'householdIncome', 'age', 'householdType', 'eligibleChildren',
      'onRecipientList', 'appAccess', 'counterReachable', 'hasHelper', 'actsOnDay', 'citizenship',
    ]);
    expect(factOf(c, 'state')).toEqual({ key: 'state', value: 'SWK', source: 'data' });
    expect(factOf(c, 'appAccess')).toEqual({ key: 'appAccess', value: 'unknown', source: 'unknown' });
    const rest = c.facts.filter(f => f.key !== 'state' && f.key !== 'appAccess');
    expect(rest.every(f => f.source === 'assumed')).toBe(true);
  });

  it('takes the state from the case, else the one selected state, else unknown', () => {
    const model = fixtureModel(['app']);
    expect(factOf(oneCitizen({ state: 'SBH' }, model, { ...OPTS, states: ['SWK', 'SBH'] }), 'state'))
      .toEqual({ key: 'state', value: 'SBH', source: 'data' });
    expect(factOf(oneCitizen({}, model, { ...OPTS, states: ['SWK'] }), 'state'))
      .toEqual({ key: 'state', value: 'SWK', source: 'data' });
    expect(factOf(oneCitizen({}, model, { ...OPTS, states: ['SWK', 'SBH'] }), 'state'))
      .toEqual({ key: 'state', value: 'unknown', source: 'unknown' });
    expect(factOf(oneCitizen({}, model), 'state')).toEqual({ key: 'state', value: 'unknown', source: 'unknown' });
    expect(factOf(oneCitizen({ state: 'SBH' }, model, { ...OPTS, states: ['SWK'] }), 'state')?.source).toBe('unknown');
  });

  it('gives facts the case does not test neutral values that keep the citizen on the passing path', () => {
    const c = oneCitizen({ incomeBand: 'below', appAccess: 'usable', counterReachable: 'true' }, richModel());
    expect(factOf(c, 'onRecipientList')?.value).toBe(true);
    expect(factOf(c, 'actsOnDay')?.value).toBe('in_window');
    expect(factOf(c, 'hasHelper')?.value).toBe(false);
    expect(factOf(c, 'age')?.value).toBeGreaterThanOrEqual(60);
    expect(['widowed', 'single']).toContain(factOf(c, 'householdType')?.value);
    expect(factOf(c, 'eligibleChildren')?.value).toBeGreaterThanOrEqual(1);
    expect(runJourney(richModel(), 1, c).outcome).toBe('route_open');
  });

  it('aims neutral values at one category when the policy has several', () => {
    const model = fixtureModel(['app']);
    model.rules = [
      { id: 'RA', clauseId: '4', quote: 'q', source: 'document', kind: 'eligibility', category: 'A', conditions: [
        { field: 'householdIncome', op: '<', value: 4670 }, { field: 'householdType', op: 'in', values: ['married'] },
        { field: 'eligibleChildren', op: '>=', value: 1 },
      ] },
      { id: 'RB', clauseId: '5', quote: 'q', source: 'document', kind: 'eligibility', category: 'B', conditions: [
        { field: 'householdIncome', op: '<', value: 2500 }, { field: 'householdType', op: 'in', values: ['single'] },
        { field: 'eligibleChildren', op: '==', value: 0 },
      ] },
      ...fixtureModel(['app']).rules.filter(rule => rule.kind === 'step'),
    ];
    const c = oneCitizen({ incomeBand: 'below', appAccess: 'usable', counterReachable: 'true' }, model);
    expect(runJourney(model, 1, c).outcome).toBe('route_open');
    const noIncomeRule = { ...model, rules: model.rules.map(rule => (rule.kind === 'eligibility'
      ? { ...rule, conditions: rule.conditions.filter(cond => cond.field !== 'householdIncome') } : rule)) };
    expect(runJourney(noIncomeRule, 1, oneCitizen({ appAccess: 'usable', counterReachable: 'true' }, noIncomeRule)).outcome).toBe('route_open');
  });

  it('builds citizens whose levels match their case, so round 1 covers every measurable situation', () => {
    for (const [model, states] of [[fixtureModel(['app']), ['SWK']], [richModel(), ['SWK', 'SBH']]] as const) {
      const factors = buildFactorCatalogue(model, [...states]);
      const rows = generatePairwise(factors);
      const citizens = casesToCitizens(rows, model, { ...OPTS, states: [...states] });
      citizens.forEach((c, i) => factors.forEach(f => expect(levelOf(f.key, model, c)).toBe(rows[i]?.[f.key])));
      const report = measureCoverage(factors, model, citizens);
      expect(report.uncovered).toEqual([]);
      expect(report.covered).toBe(report.total - report.noData);
    }
  });

  it('writes one plain sentence of story from the name and labels', () => {
    const c = oneCitizen({ incomeBand: 'at', appAccess: 'not_usable', counterReachable: 'false' }, fixtureModel(['app']));
    expect(c.story.startsWith(c.name)).toBe(true);
    expect(c.story).toContain('RM4,670');
    expect(c.story).toContain("can't use the app");
    expect(c.story).toContain("can't reach a counter");
    expect(c.story.endsWith('.')).toBe(true);
    expect(c.story.split('.')).toHaveLength(2);
    expect(c.story).not.toMatch(FORBIDDEN);
    const plain = oneCitizen({ incomeBand: 'below', appAccess: 'usable', counterReachable: 'true' }, fixtureModel(['app']));
    expect(plain.story.split('.')).toHaveLength(2);
  });
});

describe('describeCitizen', () => {
  it('labels each notable fact in plain sentence case', () => {
    expect(describeCitizen(person({
      appAccess: 'not_usable', counterReachable: false, hasHelper: true, onRecipientList: false, actsOnDay: 'after_deadline',
    }))).toEqual(["Can't use the app", "Can't reach a counter", 'Has someone who can help', 'Not on the recipient list', 'Acts after the deadline']);
    expect(describeCitizen(person({ appAccess: 'unknown', counterReachable: true }))).toEqual(['App access unknown']);
  });

  it('gives no labels to a citizen with nothing notable', () => {
    expect(describeCitizen(person({
      appAccess: 'usable', counterReachable: true, hasHelper: false, onRecipientList: true, actsOnDay: 'in_window',
    }))).toEqual([]);
  });

  it('labels only known facts besides app access', () => {
    expect(describeCitizen(person({ appAccess: 'usable', counterReachable: 'unknown', hasHelper: 'unknown' }))).toEqual([]);
  });
});

describe('pickName', () => {
  it('has 40 different names, half of them women', () => {
    const people = Array.from({ length: 40 }, (_, i) => pickName(i));
    expect(new Set(people.map(p => p.name)).size).toBe(40);
    expect(people.filter(p => p.gender === 'f')).toHaveLength(20);
  });

  it('wraps any seed safely onto the list', () => {
    expect(pickName(40)).toEqual(pickName(0));
    expect(pickName(-1)).toEqual(pickName(39));
    expect(pickName(2.7)).toEqual(pickName(2));
    for (const seed of [Number.MAX_SAFE_INTEGER, -1e20, 1e300, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(pickName(seed).name.length).toBeGreaterThan(0);
    }
  });
});
