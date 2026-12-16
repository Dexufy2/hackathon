import { describe, it, expect } from 'vitest';
import type { Citizen, FactKey, FactValue } from '../types/citizen.js';
import { CitizenSchema } from '../types/citizen.js';
import type { Channel, PolicyModel, PolicyRule } from '../types/policy.js';
import { PolicyModelSchema } from '../types/policy.js';
import { checkReading, verifyQuote } from './readingCheck.js';
import { runJourney } from './journeyRunner.js';
import { fixtureCitizens, fixtureModel } from './testFixtures.js';

const cases = { // income, appAccess, counterReachable
  H1: [4669, 'usable', true], H2: [3900, 'not_usable', true], H3: [3100, 'not_usable', false],
  H4: [4200, 'unknown', false], H5: [4670, 'usable', true], H6: [4671, 'not_usable', true],
  H7: [4000, 'usable', false],
};

/** Finds one Appendix A citizen by id. */
function citizen(id: string): Citizen {
  return fixtureCitizens().find(x => x.id === id)!;
}

/** Copies a citizen with some facts replaced (a value of undefined removes the fact). */
function withFacts(base: Citizen, changes: Partial<Record<FactKey, FactValue | undefined>>): Citizen {
  const kept = base.facts.filter(f => !(f.key in changes));
  const added = Object.entries(changes).flatMap(([key, value]) =>
    value === undefined ? [] : [{ key: key as FactKey, value, source: 'assumed' as const }]);
  return { ...base, facts: [...kept, ...added] };
}

/** Adds rules to the app-only fixture model. */
function modelWith(...rules: PolicyRule[]): PolicyModel {
  const model = fixtureModel(['app']);
  model.rules.push(...rules);
  return model;
}

/** The app-only fixture model whose income category also needs vehicle ownership, which the app can't check. */
function vehicleModel(): PolicyModel {
  const model = fixtureModel(['app']);
  const income = model.rules.find(r => r.id === 'R4');
  if (income?.kind === 'eligibility') income.unchecked = ['Vehicle ownership'];
  return model;
}

describe('runJourney on the Appendix A fixture', () => {
  it.each([
    ['H1', 'route_open', 'route_open', 'route_open'],
    ['H2', 'blocked',    'route_open', 'route_open'],
    ['H3', 'blocked',    'blocked',    'blocked'],
    ['H4', 'unknown',    'unknown',    'blocked'],
    ['H5', 'excluded',   'excluded',   'excluded'],
    ['H6', 'excluded',   'excluded',   'excluded'],
    ['H7', 'route_open', 'route_open', 'blocked'],
  ])('%s: V1 app only, V2 app or counter, V3 counter only', (id, v1, v2, v3) => {
    const c = fixtureCitizens().find(x => x.id === id)!;
    expect(runJourney(fixtureModel(['app']), 1, c).outcome).toBe(v1);
    expect(runJourney(fixtureModel(['app', 'counter']), 2, c).outcome).toBe(v2);
    expect(runJourney(fixtureModel(['counter']), 3, c).outcome).toBe(v3);
  });
  it('names the blocking clause and requirement', () => {
    const j = runJourney(fixtureModel(['app']), 1, fixtureCitizens().find(x => x.id === 'H2')!);
    expect(j.blockedBy).toEqual({ ruleId: 'R10', clauseId: '10', requirement: 'step:acknowledge:channel' });
  });
  it('marks an unclear proxy rule as policy_unclear', () => {
    const m = fixtureModel(['app']);
    const step = m.rules.find(r => r.kind === 'step');
    if (step?.kind === 'step') step.proxyAllowed = 'unknown';
    const helped = { ...fixtureCitizens().find(x => x.id === 'H3')!, id: 'H3b' };
    helped.facts = helped.facts.map(f => f.key === 'hasHelper' ? { ...f, value: true } : f);
    expect(runJourney(m, 1, helped).unknownCause?.kind).toBe('policy_unclear');
  });
});

describe('Appendix A fixture', () => {
  it.each(Object.entries(cases))('%s has the Appendix A facts', (id, [income, app, counter]) => {
    const facts = citizen(id).facts;
    expect(facts.find(f => f.key === 'householdIncome')?.value).toBe(income);
    expect(facts.find(f => f.key === 'appAccess')?.value).toBe(app);
    expect(facts.find(f => f.key === 'counterReachable')?.value).toBe(counter);
  });
  it('gives every citizen the shared assumed facts and the brief names', () => {
    const all = fixtureCitizens();
    expect(all.map(c => c.name)).toEqual(['Faridah', 'Bob', 'Kong Ah Seng', 'Mary anak Jalong', 'Ravi', 'Nurul', 'Siti']);
    for (const c of all) {
      expect(CitizenSchema.parse(c)).toEqual(c);
      expect(c.facts.every(f => f.source === 'assumed')).toBe(true);
      expect(c.facts.find(f => f.key === 'hasHelper')?.value).toBe(false);
      expect(c.facts.find(f => f.key === 'onRecipientList')?.value).toBe(true);
      expect(c.facts.find(f => f.key === 'actsOnDay')?.value).toBe('in_window');
      expect(c.facts.find(f => f.key === 'state')?.value).toBe('SWK');
      expect(c).toMatchObject({ origin: 'pairwise', round: 1, createdInVersion: 1 });
    }
  });
  it('is a valid model whose quotes match their clauses', () => {
    const model = fixtureModel(['app', 'counter']);
    expect(PolicyModelSchema.parse(model)).toEqual(model);
    expect(checkReading(model.clauses, model.readings).isComplete).toBe(true);
    for (const rule of model.rules) {
      const clause = model.clauses.find(c => c.id === rule.clauseId);
      expect(verifyQuote(rule.quote, clause?.text ?? '')).toBe(true);
    }
    expect(model.rules.map(r => [r.id, r.kind, r.clauseId])).toEqual([['R4', 'eligibility', '4'], ['R10', 'step', '10']]);
  });
  it('returns fresh objects on every call', () => {
    const channels: Channel[] = ['app'];
    const first = fixtureModel(channels);
    channels.push('counter');
    const step = first.rules.find(r => r.kind === 'step');
    expect(step?.kind === 'step' && step.channels).toEqual(['app']);
    first.rules.length = 0;
    expect(fixtureModel(['app']).rules).toHaveLength(2);
    const people = fixtureCitizens();
    people[0]?.facts.splice(0);
    expect(fixtureCitizens()[0]?.facts.length).toBeGreaterThan(0);
  });
});

describe('runJourney details', () => {
  it('passes the version through and explains each check in plain words', () => {
    const j = runJourney(fixtureModel(['app']), 7, citizen('H2'));
    expect(j).toMatchObject({ citizenId: 'H2', version: 7, outcome: 'blocked' });
    expect(j.steps.map(s => s.detail)).toEqual([
      'Household income RM3,900 is under the RM4,670 limit in clause 4',
      "Can't use the app and clause 10 allows no other way to acknowledge",
    ]);
    expect(j.steps.map(s => [s.ruleId, s.clauseId, s.result])).toEqual([['R4', '4', 'pass'], ['R10', '10', 'fail']]);
    expect(j).not.toHaveProperty('unknownCause');
    expect(j).not.toHaveProperty('routeVia');
  });
  it('sets routeVia to the first usable channel in the clause order', () => {
    const j = runJourney(fixtureModel(['app', 'counter']), 2, citizen('H2'));
    expect(j.outcome).toBe('route_open');
    expect(j.routeVia).toBe('counter');
    expect(j).not.toHaveProperty('blockedBy');
    expect(j).not.toHaveProperty('unknownCause');
    expect(runJourney(fixtureModel(['counter', 'app']), 2, citizen('H1')).routeVia).toBe('counter');
  });
  it('stops at eligibility and leaves no cause on an excluded journey', () => {
    const j = runJourney(fixtureModel(['app']), 1, citizen('H5'));
    expect(j.outcome).toBe('excluded');
    expect(j.steps).toHaveLength(1);
    expect(j.steps[0]).toMatchObject({ result: 'fail', detail: 'Household income RM4,670 is not under the RM4,670 limit in clause 4' });
    expect(j).not.toHaveProperty('blockedBy');
    expect(j).not.toHaveProperty('unknownCause');
    expect(j).not.toHaveProperty('routeVia');
  });
  it('records the missing fact behind an unknown route', () => {
    const j = runJourney(fixtureModel(['app']), 1, citizen('H4'));
    expect(j.unknownCause).toEqual({ kind: 'citizen_fact', factKey: 'appAccess', ruleId: 'R10', clauseId: '10' });
    expect(j).not.toHaveProperty('blockedBy');
  });
  it('leaves a category with a fact the app cannot check Unclear, naming the fact as a data limit, not a policy fault', () => {
    const j = runJourney(vehicleModel(), 1, citizen('H1'));
    expect(j.outcome).toBe('unknown');
    expect(j.unknownCause).toEqual({ kind: 'not_checkable', ruleId: 'R4', clauseId: '4', unchecked: ['Vehicle ownership'] });
    expect(j.steps[0]).toMatchObject({ result: 'unknown', detail: "The app can't check: Vehicle ownership" });
    expect(runJourney(vehicleModel(), 1, citizen('H5')).outcome).toBe('excluded');
  });
  it('names a category with no condition as what the app cannot check', () => {
    const m = fixtureModel(['app']);
    const income = m.rules.find(r => r.id === 'R4');
    if (income?.kind === 'eligibility') income.conditions = [];
    const j = runJourney(m, 1, citizen('H1'));
    expect(j.unknownCause).toEqual({ kind: 'not_checkable', ruleId: 'R4', clauseId: '4', unchecked: ['Household'] });
    expect(j.steps[0]?.detail).toBe("The app can't check: Household");
    expect(j.assumed).toEqual({ ruleId: 'R4', clauseId: '4', unchecked: ['Household'] });
  });
  it('records the missing fact behind unknown eligibility', () => {
    const j = runJourney(fixtureModel(['app']), 1, withFacts(citizen('H1'), { householdIncome: undefined }));
    expect(j.outcome).toBe('unknown');
    expect(j.unknownCause).toEqual({ kind: 'citizen_fact', factKey: 'householdIncome', ruleId: 'R4', clauseId: '4' });
    expect(j.steps).toHaveLength(1);
    expect(j).not.toHaveProperty('assumed');
  });
  it('gives a definite outcome to a citizen with only the facts the policy asks about', () => {
    const bare = { ...citizen('H2'), facts: citizen('H2').facts.filter(f => ['householdIncome', 'appAccess', 'counterReachable'].includes(f.key)) };
    expect(runJourney(fixtureModel(['app']), 1, bare).outcome).toBe('blocked');
    expect(runJourney(fixtureModel(['app', 'counter']), 2, bare).outcome).toBe('route_open');
  });
  it('checks steps by order, not by their place in the list', () => {
    const model = fixtureModel(['app']);
    const register: PolicyRule = { id: 'R12', clauseId: '12', quote: 'q', source: 'document', kind: 'step', stepName: 'register', order: 2, channels: ['counter'], proxyAllowed: false };
    model.rules.splice(1, 0, register);
    const blocked = runJourney(model, 1, citizen('H2'));
    expect(blocked.blockedBy).toEqual({ ruleId: 'R10', clauseId: '10', requirement: 'step:acknowledge:channel' });
    const open = runJourney(model, 1, citizen('H1'));
    expect(open.steps.map(s => s.label)).toEqual(['Who is covered: Household', 'How to acknowledge', 'How to register']);
    expect(open.routeVia).toBe('app');
    expect(runJourney(model, 1, citizen('H7')).blockedBy?.requirement).toBe('step:register:channel');
  });
  it('opens a route with no routeVia when the policy has no steps', () => {
    const model = fixtureModel(['app']);
    model.rules = model.rules.filter(r => r.kind !== 'step');
    const j = runJourney(model, 1, citizen('H3'));
    expect(j.outcome).toBe('route_open');
    expect(j).not.toHaveProperty('routeVia');
  });
});

describe('runJourney recipient list and deadline', () => {
  const list = (appealAvailable: boolean | 'unknown'): PolicyRule =>
    ({ id: 'R7', clauseId: '7', quote: 'If a name is not listed', source: 'document', kind: 'list_required', appealAvailable });
  const deadline = (lateOutcome: 'excluded' | 'unknown'): PolicyRule =>
    ({ id: 'R11', clauseId: '11', quote: 'before mid-December', source: 'document', kind: 'deadline', stepName: 'acknowledge', lateOutcome });
  const offList = withFacts(citizen('H1'), { onRecipientList: false });
  const late = withFacts(citizen('H1'), { actsOnDay: 'after_deadline' });

  it('blocks a citizen who is not on the list when no appeal is available', () => {
    const j = runJourney(modelWith(list(false)), 1, offList);
    expect(j.outcome).toBe('blocked');
    expect(j.blockedBy).toEqual({ ruleId: 'R7', clauseId: '7', requirement: 'on_recipient_list' });
  });
  it('marks an unclear appeal rule as policy_unclear', () => {
    const j = runJourney(modelWith(list('unknown')), 1, offList);
    expect(j.outcome).toBe('unknown');
    expect(j.unknownCause).toEqual({ kind: 'policy_unclear', ruleId: 'R7', clauseId: '7' });
  });
  it('lets a citizen on the list, or one who can appeal, carry on', () => {
    expect(runJourney(modelWith(list(false)), 1, citizen('H1')).outcome).toBe('route_open');
    expect(runJourney(modelWith(list(true)), 1, offList).outcome).toBe('route_open');
  });
  it('checks the list before the steps', () => {
    const j = runJourney(modelWith(list(false)), 1, withFacts(citizen('H2'), { onRecipientList: false }));
    expect(j.blockedBy?.requirement).toBe('on_recipient_list');
  });
  it('excludes a late citizen when late claims are excluded', () => {
    const j = runJourney(modelWith(deadline('excluded')), 1, late);
    expect(j.outcome).toBe('excluded');
    expect(j).not.toHaveProperty('routeVia');
  });
  it('marks an unclear late outcome as policy_unclear', () => {
    const j = runJourney(modelWith(deadline('unknown')), 1, late);
    expect(j.outcome).toBe('unknown');
    expect(j.unknownCause).toEqual({ kind: 'policy_unclear', ruleId: 'R11', clauseId: '11' });
  });
  it('reports a missing list or deadline fact as citizen_fact', () => {
    const noList = runJourney(modelWith(list(false)), 1, withFacts(citizen('H1'), { onRecipientList: undefined }));
    expect(noList.unknownCause).toEqual({ kind: 'citizen_fact', factKey: 'onRecipientList', ruleId: 'R7', clauseId: '7' });
    const noDay = runJourney(modelWith(deadline('excluded')), 1, withFacts(citizen('H1'), { actsOnDay: 'unknown' }));
    expect(noDay.unknownCause).toEqual({ kind: 'citizen_fact', factKey: 'actsOnDay', ruleId: 'R11', clauseId: '11' });
  });
  it('ignores a missing list fact when an appeal is open, so a later block still shows', () => {
    const unlisted = (id: string) => withFacts(citizen(id), { onRecipientList: undefined });
    const h1 = runJourney(modelWith(list(true)), 1, unlisted('H1'));
    expect(h1.outcome).toBe('route_open');
    expect(h1.steps.find(s => s.label === 'Recipient list')).toMatchObject({
      result: 'pass', detail: "Clause 7 allows an appeal, so it doesn't matter whether they are on the recipient list",
    });
    const h2 = runJourney(modelWith(list(true)), 1, unlisted('H2'));
    expect(h2.outcome).toBe('blocked');
    expect(h2.blockedBy).toEqual({ ruleId: 'R10', clauseId: '10', requirement: 'step:acknowledge:channel' });
  });
  it('keeps a missing deadline fact unknown under either late outcome, since it decides the result', () => {
    const noDay = withFacts(citizen('H1'), { actsOnDay: undefined });
    expect(runJourney(modelWith(deadline('excluded')), 1, noDay).unknownCause?.factKey).toBe('actsOnDay');
    expect(runJourney(modelWith(deadline('unknown')), 1, noDay).unknownCause?.factKey).toBe('actsOnDay');
  });
  it('lets a citizen who acts in time claim', () => {
    const j = runJourney(modelWith(deadline('excluded')), 1, citizen('H1'));
    expect(j.outcome).toBe('route_open');
    expect(j.routeVia).toBe('app');
  });
});

describe('runJourney past a category the app cannot check', () => {
  const assumed = { ruleId: 'R4', clauseId: '4', unchecked: ['Vehicle ownership'] };

  it('assumes the citizen qualifies, says so in one info step, and tests the later steps', () => {
    const j = runJourney(vehicleModel(), 1, citizen('H1'));
    expect(j.steps.map(s => [s.label, s.ruleId, s.clauseId, s.result])).toEqual([
      ['Who is covered: Household', 'R4', '4', 'unknown'],
      ['Assumed to qualify', 'R4', '4', 'info'],
      ['How to acknowledge', 'R10', '10', 'pass'],
    ]);
    expect(j.steps[1]?.detail).toBe("The app assumed they qualify under clause 4 to test the later steps, because it can't check: Vehicle ownership");
  });
  it('stays Unclear with the data-limit cause when every later step passes, never Can claim', () => {
    const j = runJourney(vehicleModel(), 1, citizen('H1'));
    expect(j).toMatchObject({ outcome: 'unknown', assumed });
    expect(j.unknownCause).toEqual({ kind: 'not_checkable', ...assumed });
    expect(j).not.toHaveProperty('routeVia');
    expect(j).not.toHaveProperty('blockedBy');
  });
  it('ends blocked by a later step, keeping what it assumed', () => {
    const j = runJourney(vehicleModel(), 1, citizen('H2'));
    expect(j).toMatchObject({ outcome: 'blocked', assumed });
    expect(j.blockedBy).toEqual({ ruleId: 'R10', clauseId: '10', requirement: 'step:acknowledge:channel' });
    expect(j).not.toHaveProperty('unknownCause');
    expect(j.steps.at(-1)).toMatchObject({ ruleId: 'R10', result: 'fail' });
  });
  it('ends unknown on a later missing fact or unclear rule, keeping that cause and what it assumed', () => {
    const missing = runJourney(vehicleModel(), 1, citizen('H4'));
    expect(missing).toMatchObject({ outcome: 'unknown', assumed });
    expect(missing.unknownCause).toEqual({ kind: 'citizen_fact', factKey: 'appAccess', ruleId: 'R10', clauseId: '10' });
    const appeal: PolicyRule = { id: 'R7', clauseId: '7', quote: 'q', source: 'document', kind: 'list_required', appealAvailable: 'unknown' };
    const m = vehicleModel();
    m.rules.push(appeal);
    const unclear = runJourney(m, 1, withFacts(citizen('H1'), { onRecipientList: false }));
    expect(unclear).toMatchObject({ outcome: 'unknown', assumed });
    expect(unclear.unknownCause).toEqual({ kind: 'policy_unclear', ruleId: 'R7', clauseId: '7' });
  });
  it('ends excluded by a later deadline, keeping what it assumed', () => {
    const late: PolicyRule = { id: 'R11', clauseId: '11', quote: 'q', source: 'document', kind: 'deadline', stepName: 'acknowledge', lateOutcome: 'excluded' };
    const m = vehicleModel();
    m.rules.push(late);
    const j = runJourney(m, 1, withFacts(citizen('H1'), { actsOnDay: 'after_deadline' }));
    expect(j).toMatchObject({ outcome: 'excluded', assumed });
    expect(j).not.toHaveProperty('unknownCause');
  });
  it('still stops at a missing citizen fact, with nothing assumed', () => {
    const j = runJourney(vehicleModel(), 1, withFacts(citizen('H2'), { householdIncome: undefined }));
    expect(j.outcome).toBe('unknown');
    expect(j.unknownCause).toEqual({ kind: 'citizen_fact', factKey: 'householdIncome', ruleId: 'R4', clauseId: '4' });
    expect(j.steps).toHaveLength(1);
    expect(j).not.toHaveProperty('assumed');
  });
  it('assumes nothing for a citizen the checkable conditions already exclude', () => {
    const j = runJourney(vehicleModel(), 1, citizen('H6'));
    expect(j.outcome).toBe('excluded');
    expect(j).not.toHaveProperty('assumed');
  });
});
