import { describe, expect, it } from 'vitest';
import type { Channel, PolicyModel } from '../types/policy.js';
import type { Journey } from '../types/journey.js';
import type { Issue } from '../types/issue.js';
import { fixtureCitizens, fixtureModel } from './testFixtures.js';
import { runJourney } from './journeyRunner.js';
import { groupIssues, issueKeyOf, severityFor } from './issueGrouping.js';

const run = (ch: Channel[], v: number) => fixtureCitizens().map(c => runJourney(fixtureModel(ch), v, c));

const unclearJourney = (citizenId: string): Journey => ({
  citizenId, version: 1, outcome: 'unknown', steps: [],
  unknownCause: { kind: 'policy_unclear', clauseId: '10', ruleId: 'R10' },
});

const wordingModel = (answer: 'not_sure' | 'confirm'): PolicyModel => {
  const model = fixtureModel(['app']);
  model.readings = [{ clauseId: '7', status: 'unclear', plainSummary: 'Unclear.', quotes: [], ruleIds: [] }];
  model.questions = [{ id: 'Q1', clauseId: '7', text: 'What does clause 7 mean?', answer: { kind: answer } }];
  return model;
};

const baseIssue = (over: Partial<Issue>): Issue => ({
  id: 'CZ-001', key: '10:step:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
  title: 't', clauseId: '10', witnessIds: ['H2'], firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }], ...over,
});

describe('severityFor', () => {
  it('maps each kind', () => {
    expect([severityFor('no_route'), severityFor('unclear_rule'), severityFor('wording')]).toEqual(['critical', 'medium', 'low']);
  });
});

describe('issueKeyOf', () => {
  it('keys blocked, unclear and other journeys', () => {
    const journeys = run(['app'], 1);
    expect(issueKeyOf(journeys[1]!)).toBe('10:step:channel');
    expect(issueKeyOf(unclearJourney('X'))).toBe('10:unclear:R10');
    expect(issueKeyOf(journeys[0]!)).toBeUndefined();
  });
});

describe('groupIssues', () => {
  it('groups H2 and H3 into one critical issue', () => {
    const issues = groupIssues({ journeys: run(['app'], 1), model: fixtureModel(['app']), version: 1, previous: [] });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ id: 'CZ-001', key: '10:step:channel', severity: 'critical', type: 'confirmed', witnessIds: ['H2', 'H3'], status: 'new' });
    expect(issues[0]?.title).toBe('“Acknowledge” can only be done through the app');
  });
  it('keeps the same issue id across versions', () => {
    const v1 = groupIssues({ journeys: run(['app'], 1), model: fixtureModel(['app']), version: 1, previous: [] });
    const v2 = groupIssues({ journeys: run(['app', 'counter'], 2), model: fixtureModel(['app', 'counter']), version: 2, previous: v1 });
    expect(v2.find(i => i.key === v1[0]!.key)?.id).toBe('CZ-001');
  });
  it('keeps one issue id when AI rewords the step name on reread', () => {
    const rename = (stepName: string): PolicyModel => {
      const model = fixtureModel(['app']);
      const step = model.rules.find(r => r.id === 'R10');
      if (step?.kind === 'step') step.stepName = stepName;
      return model;
    };
    const m1 = rename('activate S Pay Global account');
    const m2 = rename('activate');
    const v1 = groupIssues({ journeys: fixtureCitizens().map(c => runJourney(m1, 1, c)), model: m1, version: 1, previous: [] });
    const v2 = groupIssues({ journeys: fixtureCitizens().map(c => runJourney(m2, 2, c)), model: m2, version: 2, previous: v1 });
    expect(v2).toHaveLength(1);
    expect(v2[0]).toMatchObject({
      id: 'CZ-001',
      key: '10:step:channel',
      status: 'open',
      title: '“Activate” can only be done through the app',
    });
  });
  it('titles a two-channel step', () => {
    const issues = groupIssues({ journeys: run(['app', 'counter'], 2), model: fixtureModel(['app', 'counter']), version: 2, previous: [] });
    expect(issues[0]?.title).toBe('“Acknowledge” can only be done through the app or a counter');
  });
  it('turns a policy_unclear journey into a medium unclear_rule issue', () => {
    const model = fixtureModel(['app']);
    const rule = model.rules.find(r => r.id === 'R10');
    if (rule?.kind === 'step') rule.proxyAllowed = 'unknown';
    const issues = groupIssues({ journeys: [unclearJourney('A'), unclearJourney('B')], model, version: 1, previous: [] });
    expect(issues[0]).toMatchObject({ key: '10:unclear:R10', kind: 'unclear_rule', severity: 'medium', witnessIds: ['A', 'B'] });
    expect(issues[0]?.title).toBe("Clause 10 doesn't say whether someone can act for the recipient");
  });
  it('raises no issue for Unclear outcomes the app just cannot check, but groups a later block on an assumed journey', () => {
    const model = fixtureModel(['app']);
    const income = model.rules.find(r => r.id === 'R4');
    if (income?.kind === 'eligibility') income.unchecked = ['Vehicle ownership'];
    const journeys = fixtureCitizens().map(c => runJourney(model, 1, c));
    const dataLimit = journeys.filter(j => j.unknownCause?.kind === 'not_checkable');
    expect(dataLimit.map(j => j.citizenId)).toEqual(['H1', 'H7']);
    expect(dataLimit.map(issueKeyOf)).toEqual([undefined, undefined]);
    const issues = groupIssues({ journeys, model, version: 1, previous: [] });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ key: '10:step:channel', kind: 'no_route', severity: 'critical', witnessIds: ['H2', 'H3'] });
    expect(journeys.filter(j => j.outcome === 'blocked').every(j => j.assumed?.ruleId === 'R4')).toBe(true);
  });
  it('raises a low wording issue for a not_sure unclear clause', () => {
    const issues = groupIssues({ journeys: [], model: wordingModel('not_sure'), version: 1, previous: [] });
    expect(issues[0]).toMatchObject({ key: '7:wording', kind: 'wording', severity: 'low', type: 'confirmed', witnessIds: [], title: 'Clause 7 wording is unclear' });
    expect(groupIssues({ journeys: [], model: wordingModel('confirm'), version: 1, previous: [] })).toEqual([]);
  });
  it('suppresses the wording issue when another issue covers the clause', () => {
    const model = wordingModel('not_sure');
    const journey: Journey = { citizenId: 'A', version: 1, outcome: 'blocked', steps: [], blockedBy: { ruleId: 'R7', clauseId: '7', requirement: 'on_recipient_list' } };
    const issues = groupIssues({ journeys: [journey], model, version: 1, previous: [] });
    expect(issues.map(i => i.key)).toEqual(['7:on_recipient_list']);
  });
  it('reopens a fixed issue that has witnesses again', () => {
    const previous = [baseIssue({ status: 'fixed', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }] })];
    const [issue] = groupIssues({ journeys: run(['app'], 3), model: fixtureModel(['app']), version: 3, previous });
    expect(issue).toMatchObject({ id: 'CZ-001', status: 'reopened', witnessIds: ['H2', 'H3'] });
    expect(issue?.history.at(-1)).toEqual({ version: 3, status: 'reopened' });
  });
  it('moves new to open in a later version, and keeps new in the same version', () => {
    const previous = [baseIssue({})];
    const same = groupIssues({ journeys: run(['app'], 1), model: fixtureModel(['app']), version: 1, previous });
    expect(same[0]?.status).toBe('new');
    expect(same[0]?.history).toEqual([{ version: 1, status: 'new' }]);
    const later = groupIssues({ journeys: run(['app'], 2), model: fixtureModel(['app']), version: 2, previous });
    expect(later[0]?.status).toBe('open');
    expect(later[0]?.history).toEqual([{ version: 1, status: 'new' }, { version: 2, status: 'open' }]);
  });
  it('keeps a previous issue with no witnesses, status unchanged', () => {
    const previous = [baseIssue({ status: 'open' })];
    const issues = groupIssues({ journeys: [], model: fixtureModel(['app', 'counter']), version: 2, previous });
    expect(issues).toEqual([{ ...previous[0], witnessIds: [] }]);
  });
  it('passes judgement issues through and continues ids after them', () => {
    const judgement = baseIssue({ id: 'CZ-004', key: 'J1', type: 'judgement', kind: 'unclear_rule', severity: 'medium', witnessIds: ['H4'], aiNote: 'note' });
    const issues = groupIssues({ journeys: run(['app'], 1), model: fixtureModel(['app']), version: 1, previous: [judgement] });
    expect(issues.map(i => i.id)).toEqual(['CZ-004', 'CZ-005']);
    expect(issues[0]).toEqual(judgement);
  });
  it('titles a procedural_barrier blocked journey cleanly', () => {
    const journey: Journey = {
      citizenId: 'CZ-0001',
      version: 1,
      outcome: 'blocked',
      steps: [],
      blockedBy: { ruleId: 'SIM', clauseId: '12', requirement: 'procedural_barrier' },
    };
    const issues = groupIssues({ journeys: [journey], model: fixtureModel(['app']), version: 1, previous: [] });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      key: '12:procedural_barrier',
      kind: 'no_route',
      severity: 'critical',
      clauseId: '12',
      title: 'Clause 12 creates a practical or procedural barrier',
      witnessIds: ['CZ-0001'],
    });
  });
});
