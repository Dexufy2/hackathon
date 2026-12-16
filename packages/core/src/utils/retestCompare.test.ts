import { describe, expect, it } from 'vitest';
import type { Channel } from '../types/policy.js';
import type { Journey } from '../types/journey.js';
import { fixtureCitizens, fixtureModel } from './testFixtures.js';
import { runJourney } from './journeyRunner.js';
import { compareVersions } from './retestCompare.js';

const run = (ch: Channel[], v: number) => fixtureCitizens().map(c => runJourney(fixtureModel(ch), v, c));
const journey = (citizenId: string, outcome: Journey['outcome']): Journey => ({ citizenId, version: 1, outcome, steps: [] });

describe('compareVersions', () => {
  it('V1 to V2 fixes H2 and keeps H3 broken', () => {
    const r = compareVersions({ before: run(['app'], 1), after: run(['app', 'counter'], 2), intents: ['add_route'] });
    expect(r.transitions.find(t => t.citizenId === 'H2')?.kind).toBe('fixed');
    expect(r.transitions.find(t => t.citizenId === 'H3')?.kind).toBe('still_broken');
    expect(r.counts.side_effect).toBe(0);
    expect([r.fromVersion, r.toVersion]).toEqual([1, 2]);
    expect(r.newIssueKeys).toEqual([]);
  });
  it('V2 to V3 catches the planted side effect on H7', () => {
    const r = compareVersions({ before: run(['app', 'counter'], 2), after: run(['counter'], 3), intents: ['add_route'] });
    expect(r.transitions.find(t => t.citizenId === 'H7')).toMatchObject({ before: 'route_open', after: 'blocked', kind: 'side_effect' });
    expect(r.counts.side_effect).toBe(1);
  });
  it('counts every kind, with zeros', () => {
    const r = compareVersions({ before: [], after: [], intents: [] });
    expect(Object.keys(r.counts).sort()).toEqual(['fixed', 'intended_change', 'side_effect', 'still_broken', 'still_works', 'unchanged_other']);
    expect(Object.values(r.counts).every(n => n === 0)).toBe(true);
  });
  it('treats route_open to excluded as intended when eligibility changes', () => {
    const before = [journey('A', 'route_open')];
    const after = [journey('A', 'excluded')];
    expect(compareVersions({ before, after, intents: ['change_eligibility'] }).transitions[0]?.kind).toBe('intended_change');
    expect(compareVersions({ before, after, intents: ['add_route'] }).transitions[0]?.kind).toBe('side_effect');
  });
  it('drops the barrier key when a fix leaves a citizen assumed to qualify Unclear, without counting them as fixed', () => {
    const vehicle = (ch: Channel[]) => {
      const model = fixtureModel(ch);
      model.rules = model.rules.map(r => (r.kind === 'eligibility' ? { ...r, unchecked: ['Vehicle ownership'] } : r));
      return model;
    };
    const before = fixtureCitizens().map(c => runJourney(vehicle(['app']), 1, c));
    const after = fixtureCitizens().map(c => runJourney(vehicle(['app', 'counter']), 2, c));
    const h2 = compareVersions({ before, after, intents: ['add_route'] }).transitions.find(t => t.citizenId === 'H2');
    expect(h2).toMatchObject({ before: 'blocked', after: 'unknown', kind: 'unchanged_other', issueKeyBefore: '10:step:channel' });
    expect(h2).not.toHaveProperty('issueKeyAfter');
  });
  it('carries the unclear key for a policy_unclear citizen', () => {
    const unclear: Journey = { ...journey('A', 'unknown'), unknownCause: { kind: 'policy_unclear', clauseId: '10', ruleId: 'R10' } };
    const r = compareVersions({ before: [journey('A', 'route_open')], after: [unclear], intents: [] });
    expect(r.transitions[0]?.issueKeyAfter).toBe('10:unclear:R10');
    expect(r.newIssueKeys).toEqual([]);
  });
  it('skips citizens present in only one list', () => {
    const r = compareVersions({ before: [journey('A', 'route_open')], after: [journey('B', 'route_open')], intents: [] });
    expect(r.transitions).toEqual([]);
  });
  it('lists new blocked keys once, in first-seen order', () => {
    const r = compareVersions({ before: run(['app', 'counter'], 2), after: run(['counter'], 3), intents: [] });
    expect(r.newIssueKeys).toEqual([]);
    const blocked = (id: string, clauseId: string, requirement: string): Journey =>
      ({ ...journey(id, 'blocked'), blockedBy: { ruleId: 'R', clauseId, requirement } });
    const after = [blocked('A', '5', 'on_recipient_list'), blocked('B', '5', 'on_recipient_list'), blocked('C', '10', 'step:acknowledge:channel')];
    const r2 = compareVersions({ before: [blocked('A', '10', 'step:acknowledge:channel')], after, intents: [] });
    expect(r2.newIssueKeys).toEqual(['5:on_recipient_list']);
    expect(r2.transitions[0]).toMatchObject({ kind: 'still_broken', issueKeyBefore: '10:step:channel', issueKeyAfter: '5:on_recipient_list' });
  });
  it('does not flag a reworded step name on the same clause as a new issue', () => {
    const blocked = (id: string, requirement: string): Journey =>
      ({ ...journey(id, 'blocked'), blockedBy: { ruleId: 'R9', clauseId: '9', requirement } });
    const r = compareVersions({
      before: [blocked('H2', 'step:activate S Pay Global account:channel')],
      after: [blocked('H2', 'step:activate:channel')],
      intents: ['add_route'],
    });
    expect(r.newIssueKeys).toEqual([]);
    expect(r.transitions[0]).toMatchObject({ kind: 'still_broken', issueKeyBefore: '9:step:channel', issueKeyAfter: '9:step:channel' });
  });
});
