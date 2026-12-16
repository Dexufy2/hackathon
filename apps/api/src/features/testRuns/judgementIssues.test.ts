import { fixtureCitizens, fixtureModel, runJourney, type Citizen, type Issue, type PolicyModel } from '@civic/core';
import { describe, expect, it } from 'vitest';
import { mergeJudgements, pickUnclear, unclearCases, type JudgedCase, type KeyedCase } from './judgementIssues.js';

/** The Appendix A model, but clause 10 doesn't say whether someone else may acknowledge for the recipient. */
function proxyUnclearModel(): PolicyModel {
  const model = fixtureModel(['app']);
  return { ...model, rules: model.rules.map((rule) => (rule.kind === 'step' ? { ...rule, proxyAllowed: 'unknown' as const } : rule)) };
}

const model = proxyUnclearModel();

/** Bob from Appendix A, with a helper, under another id and income; the rules leave his case unclear. */
function bobWithHelper(id: string, income: number, counter = true): Citizen {
  const bob = fixtureCitizens()[1] as Citizen;
  const facts = bob.facts.map((fact) => {
    if (fact.key === 'hasHelper') return { ...fact, value: true };
    if (fact.key === 'householdIncome') return { ...fact, value: income };
    return fact.key === 'counterReachable' ? { ...fact, value: counter } : fact;
  });
  return { ...bob, id, name: `Person ${id}`, facts };
}

/** Lists the unclear cases for some citizens, as the run would. */
function casesOf(citizens: Citizen[]): KeyedCase[] {
  return unclearCases(model, citizens.map((citizen) => ({ citizen, journey: runJourney(model, 1, citizen) })));
}

/** Adds the AI's view to a case. */
function judged(item: KeyedCase, reasoning = 'Clause 10 is silent on helpers.'): JudgedCase {
  return { ...item, judgement: { assessment: 'cannot_tell', reasoning, clauseIds: ['10'] } };
}

const confirmed: Issue = {
  id: 'CZ-001', key: '10:unclear:R10', kind: 'unclear_rule', severity: 'medium', type: 'confirmed',
  title: "Clause 10 doesn't say whether someone can act for the recipient", clauseId: '10', witnessIds: ['A1'],
  firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }],
};

describe('unclearCases', () => {
  it('keys a case by clause, rule, levels and labels, never by id, name or amount', () => {
    const [a, b, c] = casesOf([bobWithHelper('CZ-R2-0001', 3000), bobWithHelper('CZ-ROW-0007', 3100), bobWithHelper('X', 3000, false)]);
    expect(a?.key).toBe(b?.key);
    expect(a?.key).not.toBe(c?.key);
    expect(a?.key).toMatch(/^10:judgement:R10\|/);
    expect(a?.key).toContain('appAccess: not_usable');
    expect(a?.key).toContain("Can't use the app");
    for (const secret of ['CZ-', '3000', '3,000', 'Person']) expect(a?.key).not.toContain(secret);
  });

  it('leaves out journeys that are not policy_unclear', () => {
    expect(casesOf(fixtureCitizens())).toEqual([]);
  });

  it('leaves out Unclear journeys behind a fact the app cannot check, but keeps a later unclear rule found by assuming it', () => {
    const vehicle: PolicyModel = { ...model, rules: model.rules.map((rule) => (rule.kind === 'eligibility' ? { ...rule, unchecked: ['Vehicle ownership'] } : rule)) };
    const appUser = fixtureCitizens()[0] as Citizen;
    const tested = [appUser, bobWithHelper('A1', 3000)].map((citizen) => ({ citizen, journey: runJourney(vehicle, 1, citizen) }));
    expect(tested.map(({ journey }) => journey.unknownCause?.kind)).toEqual(['not_checkable', 'policy_unclear']);
    expect(tested.every(({ journey }) => journey.assumed?.ruleId === 'R4')).toBe(true);
    expect(unclearCases(vehicle, tested).map((item) => item.citizen.id)).toEqual(['A1']);
  });
});

describe('pickUnclear', () => {
  it('picks the first case of each key not judged yet, until the run has judged the limit', () => {
    const cases = casesOf([bobWithHelper('A1', 3000), bobWithHelper('A2', 3100), bobWithHelper('B1', 3000, false)]);
    expect(pickUnclear(cases, [], 6).map((c) => c.citizen.id)).toEqual(['A1', 'B1']);
    expect(pickUnclear(cases, [judged(cases[0] as KeyedCase)], 6).map((c) => c.citizen.id)).toEqual(['B1']);
    expect(pickUnclear(cases, [judged(cases[0] as KeyedCase)], 1)).toEqual([]);
  });
});

describe('mergeJudgements', () => {
  const cases = casesOf([bobWithHelper('A1', 3000), bobWithHelper('A2', 3100), bobWithHelper('B1', 3000, false)]);
  const [a1, , b1] = cases as [KeyedCase, KeyedCase, KeyedCase];

  it('adds a new key after the highest id, with every unclear case of that key as a witness', () => {
    const issues = mergeJudgements({ register: [confirmed], judged: [judged(a1)], unclear: cases, version: 2 });
    expect(issues).toHaveLength(2);
    expect(issues[0]).toBe(confirmed);
    expect(issues[1]).toMatchObject({
      id: 'CZ-002', key: a1.key, type: 'judgement', kind: 'unclear_rule', severity: 'medium', clauseId: '10',
      witnessIds: ['A1', 'A2'], status: 'new', firstSeenVersion: 2, history: [{ version: 2, status: 'new' }],
    });
    expect(issues[1]?.aiNote).toBe("Can't tell. Clause 10 is silent on helpers. Clauses relied on: 10.");
  });

  it('says in the note when the backup AI model wrote the judgement', () => {
    const issues = mergeJudgements({ register: [], judged: [{ ...judged(a1), backup: true }], unclear: cases, version: 2 });
    expect(issues[0]?.aiNote).toBe("Can't tell. Clause 10 is silent on helpers. Clauses relied on: 10. Written by the backup AI model while the main one was unavailable, so check it with extra care.");
  });

  it("keeps a judged key's id, status, history and first version, and refreshes its witnesses and note", () => {
    const earlier: Issue = {
      ...confirmed, id: 'CZ-007', key: a1.key, type: 'judgement', witnessIds: ['OLD'], firstSeenVersion: 1,
      status: 'open', history: [{ version: 1, status: 'new' }, { version: 2, status: 'open' }], aiNote: 'Old view.',
    };
    const [issue] = mergeJudgements({ register: [earlier], judged: [judged(a1, 'New view.')], unclear: cases, version: 3 });
    expect(issue).toMatchObject({ id: 'CZ-007', status: 'open', history: earlier.history, firstSeenVersion: 1, witnessIds: ['A1', 'A2'] });
    expect(issue?.aiNote).toContain('New view.');
  });

  it('leaves a key no unclear case has any more with its id, status, history and note, and no witnesses', () => {
    const gone: Issue = { ...confirmed, id: 'CZ-004', key: b1.key, type: 'judgement', witnessIds: ['B0'], status: 'open', aiNote: 'Old view.' };
    const stillUnclear = cases.filter((item) => item.key !== b1.key);
    const issues = mergeJudgements({ register: [gone], judged: [judged(a1)], unclear: stillUnclear, version: 2 });
    expect(issues.find((i) => i.id === 'CZ-004')).toEqual({ ...gone, witnessIds: [] });
    expect(issues.find((i) => i.key === a1.key)?.id).toBe('CZ-005');
  });

  it('gives a key this run did not judge, but still sees, its current witnesses and keeps everything else', () => {
    const seen: Issue = { ...confirmed, id: 'CZ-004', key: b1.key, type: 'judgement', witnessIds: ['B0'], status: 'open', aiNote: 'Old view.' };
    const issues = mergeJudgements({ register: [seen], judged: [], unclear: cases, version: 2 });
    expect(issues).toEqual([{ ...seen, witnessIds: ['B1'] }]);
  });
});
