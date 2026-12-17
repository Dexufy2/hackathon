import { describe, expect, it } from 'vitest';
import type { Issue } from '../types/issue.js';
import type { RetestResult, Transition } from '../types/retest.js';
import { fixtureCitizens, fixtureModel } from './testFixtures.js';
import { runJourney } from './journeyRunner.js';
import { compareVersions } from './retestCompare.js';
import { groupIssues } from './issueGrouping.js';
import { issueTally } from './issueTally.js';
import { applyIssueOutcomes, countRegressions, fixRetested, resolveIssueOutcomes, summarizeOutcomes } from './issueResolution.js';
import { skasRun } from './skasRunFixture.js';
import { strSara } from './strSaraFixture.js';

const model = fixtureModel(['app', 'counter']);

function issue(id: string, key: string, over: Partial<Issue> = {}): Issue {
  return {
    id, key, kind: 'no_route', severity: 'critical', type: 'confirmed', title: id, clauseId: key.split(':')[0] ?? '10',
    witnessIds: [], firstSeenVersion: 1, status: 'open', history: [{ version: 1, status: 'new' }], ...over,
  };
}

function result(transitions: Transition[]): RetestResult {
  return {
    fromVersion: 1, toVersion: 2, transitions, newIssueKeys: [],
    counts: { fixed: 0, still_broken: 0, side_effect: transitions.filter((t) => t.kind === 'side_effect').length, intended_change: 0, still_works: 0, unchanged_other: 0 },
  };
}

const fixedT = (id: string, key: string): Transition => ({ citizenId: id, before: 'blocked', after: 'route_open', kind: 'fixed', issueKeyBefore: key });
const stuckT = (id: string, key: string): Transition => ({ citizenId: id, before: 'blocked', after: 'blocked', kind: 'still_broken', issueKeyBefore: key, issueKeyAfter: key });
const brokeT = (id: string, key: string): Transition => ({ citizenId: id, before: 'route_open', after: 'blocked', kind: 'side_effect', issueKeyAfter: key });
const fineT = (id: string): Transition => ({ citizenId: id, before: 'route_open', after: 'route_open', kind: 'still_works' });

describe('resolveIssueOutcomes', () => {
  it('calls an issue fixed when its barrier no longer occurs, and open when it persists', () => {
    const a = issue('CZ-001', '3:on_recipient_list', { witnessIds: ['A'] });
    const b = issue('CZ-002', '9:step:channel', { witnessIds: ['B'] });
    const outcomes = resolveIssueOutcomes({
      issues: [a, b], previous: [a, b], model,
      result: result([fixedT('A', a.key), stuckT('B', b.key)]),
    });
    expect(outcomes.map((o) => [o.issueId, o.verdict, o.basis])).toEqual([
      ['CZ-001', 'fixed', 'barrier_gone'],
      ['CZ-002', 'open', 'barrier_persists'],
    ]);
    expect(outcomes[0]).toMatchObject({ witnessesBefore: 1, witnessesAfter: 0 });
  });

  it('calls a fixed issue whose barrier comes back reopened', () => {
    const previous = issue('CZ-001', '3:on_recipient_list', { status: 'fixed', witnessIds: [] });
    const regrouped = { ...previous, status: 'reopened' as const, witnessIds: ['A'] };
    const [outcome] = resolveIssueOutcomes({ issues: [regrouped], previous: [previous], model, result: result([brokeT('A', previous.key)]) });
    expect(outcome).toMatchObject({ verdict: 'reopened', basis: 'barrier_returned' });
  });

  it('tells a new barrier from a regression of someone who could claim before', () => {
    const fresh = issue('CZ-003', '10:step:channel', { status: 'new', firstSeenVersion: 2, history: [{ version: 2, status: 'new' }] });
    const other = issue('CZ-004', '4:procedural_barrier', { status: 'new', firstSeenVersion: 2, history: [{ version: 2, status: 'new' }] });
    const unknownBefore: Transition = { citizenId: 'C', before: 'unknown', after: 'blocked', kind: 'unchanged_other', issueKeyAfter: other.key };
    const outcomes = resolveIssueOutcomes({ issues: [fresh, other], previous: [], model, result: result([brokeT('B', fresh.key), unknownBefore]) });
    expect(outcomes.map((o) => o.verdict)).toEqual(['regression', 'new']);
  });

  it('keeps a judgement issue unverified, since rules cannot decide it', () => {
    const judged = issue('CZ-005', '10:unclear:R10', { type: 'judgement', kind: 'unclear_rule', severity: 'medium' });
    const [outcome] = resolveIssueOutcomes({ issues: [judged], previous: [judged], model, result: result([fineT('A')]) });
    expect(outcome).toMatchObject({ verdict: 'unverified', basis: 'needs_judgement' });
  });

  it('is unverified when the citizens an issue was found with were not replayed', () => {
    const lost = issue('CZ-006', '10:step:channel', { witnessIds: ['GONE'] });
    const [outcome] = resolveIssueOutcomes({ issues: [{ ...lost, witnessIds: [] }], previous: [lost], model, result: result([fineT('A')]) });
    expect(outcome).toMatchObject({ verdict: 'unverified', basis: 'not_replayed' });
  });

  it('keeps an issue the retest cannot re-check unverified, never fixed: its barrier never occurs in the rules-only replay', () => {
    const citizens = fixtureCitizens();
    const before = citizens.map((c) => runJourney(model, 1, c));
    const after = citizens.map((c) => runJourney(model, 2, c));
    const claimant = before.find((journey) => journey.outcome === 'route_open')?.citizenId ?? '';
    // Found in the test run on a citizen the rules let claim (as a simulated barrier is), so the replay never shows it.
    const unseen = issue('CZ-099', '10:procedural_barrier', { witnessIds: [claimant] });
    const previous = [...groupIssues({ journeys: before, model, version: 1, previous: [] }), unseen];
    const compared = compareVersions({ before, after, intents: [] });
    const issues = groupIssues({ journeys: after, model, version: 2, previous });
    const outcomes = resolveIssueOutcomes({ issues, previous, result: compared, model });
    expect(outcomes.find((o) => o.issueId === 'CZ-099')).toMatchObject({ verdict: 'unverified', basis: 'not_reproduced', witnessesBefore: 0, witnessesAfter: 0 });
    expect(applyIssueOutcomes(issues, outcomes, 2).find((i) => i.id === 'CZ-099')).toMatchObject({ status: 'open', history: [{ version: 1, status: 'new' }] });
  });

  it('reads a wording issue from the new version: fixed once its clause reads clearly', () => {
    const wording = issue('CZ-007', '10:wording', { kind: 'wording', severity: 'low' });
    const clear = resolveIssueOutcomes({ issues: [wording], previous: [wording], model, result: result([]) });
    expect(clear[0]).toMatchObject({ verdict: 'fixed', basis: 'reads_clearly' });
    const unclearModel = { ...model, readings: model.readings.map((r) => (r.clauseId === '10' ? { ...r, status: 'unclear' as const } : r)) };
    const unclear = resolveIssueOutcomes({ issues: [wording], previous: [wording], model: unclearModel, result: result([]) });
    expect(unclear[0]).toMatchObject({ verdict: 'open', basis: 'still_unclear' });
  });

  it('works end to end on the Appendix A fixture: adding a counter route fixes Bob and keeps the issue open for Kong', () => {
    const citizens = fixtureCitizens();
    const v1 = fixtureModel(['app']);
    const before = citizens.map((c) => runJourney(v1, 1, c));
    const after = citizens.map((c) => runJourney(model, 2, c));
    const previous = groupIssues({ journeys: before, model: v1, version: 1, previous: [] });
    const compared = compareVersions({ before, after, intents: ['add_route'] });
    const issues = groupIssues({ journeys: after, model, version: 2, previous });
    const outcomes = resolveIssueOutcomes({ issues, previous, result: compared, model });
    const channel = outcomes.find((o) => issues.find((i) => i.id === o.issueId)?.key === '10:step:channel');
    expect(channel?.verdict).toBe('open');
    expect(channel?.witnessesBefore).toBeGreaterThan(channel?.witnessesAfter ?? 0);
  });
});

describe('applyIssueOutcomes', () => {
  it('marks evidence-fixed issues fixed with a history entry, once, and leaves the rest alone', () => {
    const a = issue('CZ-001', '3:on_recipient_list');
    const b = issue('CZ-002', '9:step:channel');
    const outcomes = resolveIssueOutcomes({ issues: [a, b], previous: [a, b], model, result: result([fixedT('A', a.key), stuckT('B', b.key)]) });
    const applied = applyIssueOutcomes([a, b], outcomes, 2);
    expect(applied[0]).toMatchObject({ status: 'fixed', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }] });
    expect(applied[1]).toBe(b);
    expect(applyIssueOutcomes(applied, outcomes, 2)[0]?.history).toHaveLength(2);
  });

  it('sets a fixed issue the retest shows came back to reopened, so the open count matches the verdicts', () => {
    // A wording issue fixed in version 2 whose clause still reads unclear in version 3: regrouping can't reopen it,
    // since a wording issue has no test citizens to find it with, so the verdict must.
    const wording = issue('CZ-007', '10:wording', {
      kind: 'wording', severity: 'low', status: 'fixed', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }],
    });
    const unclearModel = { ...model, readings: model.readings.map((r) => (r.clauseId === '10' ? { ...r, status: 'unclear' as const } : r)) };
    const outcomes = resolveIssueOutcomes({ issues: [wording], previous: [wording], model: unclearModel, result: result([]) });
    expect(outcomes[0]).toMatchObject({ verdict: 'reopened', basis: 'still_unclear' });
    const applied = applyIssueOutcomes([wording], outcomes, 3);
    expect(applied[0]).toMatchObject({ status: 'reopened', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }, { version: 3, status: 'reopened' }] });
    expect(issueTally(applied).open).toBe(summarizeOutcomes(outcomes, result([])).remaining);
    expect(applyIssueOutcomes(applied, outcomes, 3)[0]?.history).toHaveLength(3);
  });

  it('leaves an issue regrouping already reopened as it is, with one history entry for the version', () => {
    const channel = issue('CZ-002', '9:step:channel', {
      status: 'fixed', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }],
    });
    const retest = { ...result([stuckT('B', channel.key)]), fromVersion: 2, toVersion: 3 };
    const regrouped = [{ ...channel, status: 'reopened' as const, witnessIds: ['B'], history: [...channel.history, { version: 3, status: 'reopened' as const }] }];
    const outcomes = resolveIssueOutcomes({ issues: regrouped, previous: [channel], model, result: retest });
    expect(outcomes[0]?.verdict).toBe('reopened');
    expect(applyIssueOutcomes(regrouped, outcomes, 3)[0]).toBe(regrouped[0]);
  });
});

describe('summarizeOutcomes and countRegressions', () => {
  it('counts resolved, remaining by severity, new issues and regressions less the ones recorded as intended', () => {
    const a = issue('CZ-001', '3:on_recipient_list');
    const b = issue('CZ-002', '9:step:channel', { severity: 'medium' });
    const c = issue('CZ-003', '10:step:channel', { status: 'new', firstSeenVersion: 2 });
    const retest = result([fixedT('A', a.key), stuckT('B', b.key), brokeT('C', c.key), brokeT('D', c.key)]);
    const outcomes = resolveIssueOutcomes({ issues: [a, b, c], previous: [a, b], model, result: retest });
    expect(summarizeOutcomes(outcomes, retest)).toEqual({
      resolved: 1, remaining: 2, newIssues: 1, regressions: 2, worseIssueIds: ['CZ-003'], moreBlockedHouseholds: 0, fewerEligibleHouseholds: 0, gotWorse: true,
      remainingBySeverity: { critical: 1, medium: 1, low: 0 },
    });
    const decided = { ...retest, decisions: [{ citizenId: 'C', decision: 'approve' as const, at: 'now' }] };
    expect(countRegressions(decided)).toBe(1);
  });

  it('counts an open issue as worse when more test citizens hit it: the SKAS run, CZ-002 from 5 to 9', () => {
    const summary = summarizeOutcomes(skasRun.issueOutcomes, result([]));
    expect(skasRun.issueOutcomes.find((o) => o.issueId === 'CZ-002')).toMatchObject({ verdict: 'open', witnessesBefore: 5, witnessesAfter: 9 });
    expect(summary.regressions).toBe(0);
    // CZ-012 is a new issue in that retest, which counts as worse too.
    expect(summary.worseIssueIds).toEqual(['CZ-002', 'CZ-012']);
    expect(summary.gotWorse).toBe(true);
  });

  it('counts a regression row as worse even when nobody became blocked: could claim, now unclear', () => {
    const fresh = issue('CZ-005', '4:unclear:R4a', { kind: 'unclear_rule', status: 'new', firstSeenVersion: 2 });
    const unclearNow: Transition = { citizenId: 'E', before: 'route_open', after: 'unknown', kind: 'unchanged_other', issueKeyAfter: fresh.key };
    const retest = result([unclearNow]);
    const outcomes = resolveIssueOutcomes({ issues: [fresh], previous: [], model, result: retest });
    expect(outcomes[0]?.verdict).toBe('regression');
    expect(summarizeOutcomes(outcomes, retest)).toMatchObject({ regressions: 0, worseIssueIds: ['CZ-005'], gotWorse: true });
  });

  it('counts a new issue as worse even when no test citizen lost a claim and no household moved', () => {
    const fresh = issue('CZ-006', '10:step:channel', { status: 'new', firstSeenVersion: 2, history: [{ version: 2, status: 'new' }] });
    const unclearToBlocked: Transition = { citizenId: 'F', before: 'unknown', after: 'blocked', kind: 'unchanged_other', issueKeyAfter: fresh.key };
    const retest = result([unclearToBlocked]);
    const outcomes = resolveIssueOutcomes({ issues: [fresh], previous: [], model, result: retest });
    expect(outcomes[0]?.verdict).toBe('new');
    expect(summarizeOutcomes(outcomes, retest)).toMatchObject({ regressions: 0, newIssues: 1, worseIssueIds: ['CZ-006'], gotWorse: true });
  });

  it('counts more blocked modelled households as worse even when no test citizen lost a claim: STR & SARA, Unclear to Blocked', () => {
    const { issueOutcomes, impactDelta } = strSara.retestV2;
    const summary = summarizeOutcomes(issueOutcomes, { ...result([]), impactDelta });
    expect(summary).toMatchObject({ resolved: 3, remaining: 7, newIssues: 0, regressions: 0, moreBlockedHouseholds: 279489, fewerEligibleHouseholds: 0, gotWorse: true });
    expect(summary.worseIssueIds).toEqual(['CZ-002']);
    const steady = issueOutcomes.map((o) => (o.issueId === 'CZ-002' ? { ...o, witnessesAfter: o.witnessesBefore } : o));
    expect(summarizeOutcomes(steady, { ...result([]), impactDelta })).toMatchObject({ worseIssueIds: [], gotWorse: true });
  });

  it('counts fewer modelled households who can claim as worse', () => {
    const impactDelta = { ...strSara.retestV2.impactDelta, blockedHouseholdsDelta: -402390, eligibleHouseholdsDelta: -772978.4 };
    expect(summarizeOutcomes([], { ...result([]), impactDelta })).toMatchObject({ moreBlockedHouseholds: 0, fewerEligibleHouseholds: 772978, gotWorse: true });
  });

  it('does not count a drop in Can claim as worse when a side assumed who qualifies, since Can claim is then a minimum', () => {
    const impactDelta = { ...strSara.retestV2.impactDelta, blockedHouseholdsDelta: 0, eligibleHouseholdsDelta: -12141, assumedCoverage: true };
    expect(summarizeOutcomes([], { ...result([]), impactDelta })).toMatchObject({ moreBlockedHouseholds: 0, fewerEligibleHouseholds: 0, gotWorse: false });
  });

  it('finds nothing worse when every issue holds or improves', () => {
    const a = issue('CZ-001', '3:on_recipient_list');
    const retest = result([stuckT('A', a.key), fixedT('B', a.key)]);
    const outcomes = resolveIssueOutcomes({ issues: [a], previous: [a], model, result: retest });
    expect(summarizeOutcomes(outcomes, retest)).toMatchObject({ worseIssueIds: [], gotWorse: false });
  });
});

describe('fixRetested', () => {
  const model = fixtureModel(['app']);
  const counts = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };
  const retest: RetestResult = { fromVersion: 1, toVersion: 2, transitions: [], newIssueKeys: [], counts };
  const version = (number: number, confirmed = true) => ({ number, model, editedClauseIds: [], ...(confirmed ? { confirmedAt: 'T' } : {}) });

  it('is true only once the latest confirmed fix version has been retested', () => {
    expect(fixRetested({ versions: [version(1)], retests: [] })).toBe(false);
    expect(fixRetested({ versions: [version(1), version(2)], retests: [] })).toBe(false);
    expect(fixRetested({ versions: [version(1), version(2)], retests: [retest] })).toBe(true);
    expect(fixRetested({ versions: [version(1), version(2), version(3)], retests: [retest] })).toBe(false);
    expect(fixRetested({ versions: [version(1), version(2), version(3, false)], retests: [retest] })).toBe(true);
  });
});
