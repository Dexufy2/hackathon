import { describe, expect, it } from 'vitest';
import { fixtureModel, retestOutcomes, skasRun, strSara, type Issue, type IssueOutcome, type ProjectResponse as Project, type RetestResult } from '@civic/core';
import { barrierViewOf, headlineOf, remainingIssueIds, scorecardOf, targetedIssueIds } from './resultsFacts';

const model = fixtureModel(['app']);

function issue(id: string, clauseId: string, severity: Issue['severity'] = 'critical'): Issue {
  return {
    id, key: `${clauseId}:step:channel`, kind: 'no_route', severity, type: 'confirmed', title: id, clauseId, witnessIds: ['A'],
    firstSeenVersion: 1, status: 'open', history: [{ version: 1, status: 'new' }],
  };
}

const counts = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };

function project(change: Partial<Project> = {}): Project {
  return {
    id: 'p', name: 'p', createdAt: '', isExample: false, suite: [], runs: [], aiLog: [], approvals: [], retests: [],
    issues: [issue('CZ-001', '10'), issue('CZ-002', '9'), issue('CZ-003', '4', 'medium')],
    versions: [
      { number: 1, model, editedClauseIds: [], confirmedAt: 'x' },
      { number: 2, model, editedClauseIds: ['10', '9'], confirmedAt: 'y', amendments: [
        { clauseId: '10', addressesIssueIds: ['CZ-001'], rationale: 'r', edited: false },
        { clauseId: '9', addressesIssueIds: ['CZ-002'], rationale: 'r', edited: false },
      ] },
    ],
    ...change,
  };
}

const outcome = (issueId: string, verdict: IssueOutcome['verdict'], severity: Issue['severity'] = 'critical'): IssueOutcome =>
  ({ issueId, severity, verdict, basis: verdict === 'fixed' ? 'barrier_gone' : 'barrier_persists', witnessesBefore: 1, witnessesAfter: verdict === 'fixed' ? 0 : 1 });

const result = (change: Partial<RetestResult> = {}): RetestResult => ({ fromVersion: 1, toVersion: 2, transitions: [], newIssueKeys: [], counts, ...change });

describe('resultsFacts', () => {
  it('targets the issues the amendments address, else the issues on the changed clauses', () => {
    expect(targetedIssueIds(project(), result())).toEqual(['CZ-001', 'CZ-002']);
    const plain = project({ versions: [project().versions[0]!, { number: 2, model, editedClauseIds: ['4'], confirmedAt: 'y' }] });
    expect(targetedIssueIds(plain, result())).toEqual(['CZ-003']);
  });

  it('headlines every critical issue resolved with no regressions as a success', () => {
    const outcomes = [outcome('CZ-001', 'fixed'), outcome('CZ-002', 'fixed'), outcome('CZ-003', 'open', 'medium')];
    const headline = headlineOf(project(), result({ issueOutcomes: outcomes }), outcomes, { resolved: 2, remaining: 1, newIssues: 0, regressions: 0, worseIssueIds: [], moreBlockedHouseholds: 0, fewerEligibleHouseholds: 0, gotWorse: false, remainingBySeverity: { critical: 0, medium: 1, low: 0 } });
    expect(headline).toEqual({ title: 'Both critical issues fixed', detail: 'No regressions detected in evaluated scenarios.', tone: 'better', barrierLed: false, regressions: undefined });
  });

  it('headlines a partial fix with the regressions on their own line, as mixed', () => {
    const outcomes = [outcome('CZ-001', 'fixed'), outcome('CZ-002', 'open')];
    const headline = headlineOf(project(), result(), outcomes, { resolved: 1, remaining: 1, newIssues: 0, regressions: 2, worseIssueIds: [], moreBlockedHouseholds: 0, fewerEligibleHouseholds: 0, gotWorse: true, remainingBySeverity: { critical: 1, medium: 0, low: 0 } });
    expect(headline).toEqual({ title: '1 of 2 targeted issues fixed', detail: '', regressions: '2 regressions detected. Review them below.', tone: 'mixed', barrierLed: false });
  });

  it('never says no regressions when an open issue got worse: the SKAS run, CZ-002 from 5 to 9 test citizens', () => {
    const skasIssues = skasRun.issues.map(({ witnessCount, ...rest }) => ({ ...rest, witnessIds: Array.from({ length: witnessCount }, (_, i) => `W${i}`) }));
    const skas = project({ issues: skasIssues });
    const card = scorecardOf(skas, result({ issueOutcomes: skasRun.issueOutcomes }));
    // CZ-012 is a new issue in that retest, which counts as worse too.
    expect(card.summary).toMatchObject({ regressions: 0, worseIssueIds: ['CZ-002', 'CZ-012'], gotWorse: true });
    expect(card.headline.detail).toBe('CZ-002 and CZ-012 got worse.');
    expect(card.headline.detail).not.toMatch(/No regressions/);
    expect(card.headline.tone).toBe('mixed');
  });

  it('never says no regressions when only the modelled households got worse: STR & SARA, Unclear to Blocked', () => {
    const { issueOutcomes, impactDelta } = strSara.retestV2;
    const steady = issueOutcomes.map((o) => ({ ...o, witnessesAfter: Math.min(o.witnessesAfter, o.witnessesBefore) }));
    const card = scorecardOf(project(), result({ issueOutcomes: steady, impactDelta }));
    // More households face a barrier, so that leads the headline in the warning tone, with the fix count under it.
    expect(card.headline).toMatchObject({ title: 'An estimated 279,489 more households face a barrier than in version 1', tone: 'worse', barrierLed: true });
    expect(card.headline.detail).toBe('Version 2 fixed 1 of the 2 issues it set out to fix.');
    const full = scorecardOf(project(), result({ issueOutcomes, impactDelta }));
    expect(full.headline.detail).toBe('Version 2 fixed 1 of the 2 issues it set out to fix. CZ-002 got worse.');
    for (const detail of [card.headline.detail, full.headline.detail]) expect(detail).not.toMatch(/No regressions/);
  });

  it('leads with the rise and warns when more households face a barrier, even with most targeted issues fixed', () => {
    const outcomes = [outcome('CZ-001', 'fixed'), outcome('CZ-002', 'open')];
    const summary = { resolved: 1, remaining: 1, newIssues: 0, regressions: 46, worseIssueIds: ['CZ-002'], moreBlockedHouseholds: 658271, fewerEligibleHouseholds: 1367032, gotWorse: true, remainingBySeverity: { critical: 1, medium: 0, low: 0 } };
    const barriers = { kind: 'modelled' as const, comparison: { before: { version: 1, households: 60017, pctOfModelled: 4 }, after: { version: 2, households: 718288, pctOfModelled: 48.2 }, modelledHouseholds: 1489300, fewerHouseholds: -658271, reductionPct: -1096.8 } };
    expect(headlineOf(project(), result(), outcomes, summary, barriers)).toEqual({
      title: 'An estimated 658,271 more households face a barrier than in version 1',
      detail: 'Version 2 fixed 1 of the 2 issues it set out to fix. CZ-002 got worse. An estimated 1,367,032 fewer households can claim.',
      regressions: '46 regressions detected. Review them below.',
      tone: 'worse',
      barrierLed: true,
    });
  });

  it('uses the positive tone when fewer households face a barrier, and still shows the regression', () => {
    const outcomes = [outcome('CZ-001', 'fixed'), outcome('CZ-002', 'open')];
    const summary = { resolved: 1, remaining: 1, newIssues: 0, regressions: 1, worseIssueIds: [], moreBlockedHouseholds: 0, fewerEligibleHouseholds: 0, gotWorse: true, remainingBySeverity: { critical: 1, medium: 0, low: 0 } };
    const barriers = { kind: 'modelled' as const, comparison: { before: { version: 1, households: 25464, pctOfModelled: 3.9 }, after: { version: 2, households: 0, pctOfModelled: 0 }, modelledHouseholds: 656300, fewerHouseholds: 25464, reductionPct: 100 } };
    expect(headlineOf(project(), result(), outcomes, summary, barriers)).toEqual({
      title: '1 of 2 targeted issues fixed', detail: '', regressions: '1 regression detected. Review it below.', tone: 'better', barrierLed: false,
    });
  });

  it('never says no regressions when the retest found new issues, though nobody lost a claim', () => {
    const fresh = { ...issue('CZ-004', '7'), status: 'new' as const, firstSeenVersion: 2, history: [{ version: 2, status: 'new' as const }] };
    const outcomes = [outcome('CZ-001', 'fixed'), outcome('CZ-002', 'fixed'), { ...outcome('CZ-004', 'new'), basis: 'new_barrier' as const, witnessesBefore: 0 }];
    const card = scorecardOf(project({ issues: [...project().issues, fresh] }), result({ issueOutcomes: outcomes }));
    expect(card.summary).toMatchObject({ regressions: 0, newIssues: 1, gotWorse: true });
    expect(card.headline.detail).not.toMatch(/No regressions/);
    expect(card.headline.detail).toBe('CZ-004 got worse.');
    expect(card.headline.tone).toBe('mixed');
  });

  describe('counts only the issues the rules can re-check', () => {
    // Shaped like the saved BUDI MADANI runs: issues from the AI simulation and judgement issues come back unverified.
    const ids = Array.from({ length: 11 }, (_, i) => `CZ-${String(i + 1).padStart(3, '0')}`);
    const budi = project({
      issues: ids.map((id) => issue(id, '4')),
      versions: [project().versions[0]!, { number: 2, model, editedClauseIds: ['4'], confirmedAt: 'y', amendments: [{ clauseId: '4', addressesIssueIds: ids, rationale: 'r', edited: false }] }],
    });
    const check = (issueId: string, verdict: IssueOutcome['verdict'], witnessesBefore: number, witnessesAfter: number): IssueOutcome =>
      ({ issueId, severity: 'critical', verdict, basis: verdict === 'fixed' ? 'barrier_gone' : 'barrier_persists', witnessesBefore, witnessesAfter });
    const unverified = (issueId: string, basis: IssueOutcome['basis']): IssueOutcome => ({ issueId, severity: 'critical', verdict: 'unverified', basis, witnessesBefore: 0, witnessesAfter: 0 });
    const ai = (...list: string[]) => list.map((id) => unverified(id, 'not_reproduced'));
    const judged = (...list: string[]) => list.map((id) => unverified(id, 'needs_judgement'));
    const calm = { resolved: 1, remaining: 0, newIssues: 0, regressions: 0, worseIssueIds: [], moreBlockedHouseholds: 0, fewerEligibleHouseholds: 0, gotWorse: false, remainingBySeverity: { critical: 0, medium: 0, low: 0 } };

    it('p-68f242e4: 1 of 3 re-checkable issues fixed, and says why 8 can\'t be re-checked', () => {
      const outcomes = [...ai('CZ-001', 'CZ-002'), check('CZ-003', 'open', 18, 2), check('CZ-004', 'fixed', 11, 0), ...ai('CZ-005', 'CZ-006'), ...judged('CZ-007', 'CZ-008'), check('CZ-009', 'open', 8, 2), ...judged('CZ-010', 'CZ-011')];
      const headline = headlineOf(budi, result(), outcomes, calm);
      expect(headline.title).toBe('1 of 3 re-checkable issues fixed');
      expect(headline.recheck).toBe("Barrier hits on the re-checkable issues fell from 37 to 4. 8 issues can't be re-checked by rules: 4 found by the AI simulation, 4 need your judgement. Run a new test on version 2 to check them.");
      expect(headline.detail).toBe('No regressions detected in evaluated scenarios.');
      expect(headline.tone).toBe('mixed');
    });

    it('p-d10ae83a: 2 of 3 re-checkable issues fixed, with the new issue that got worse', () => {
      const targeted = budi.versions[1]!.amendments![0]!;
      const run = project({ ...budi, versions: [budi.versions[0]!, { ...budi.versions[1]!, amendments: [{ ...targeted, addressesIssueIds: ids.slice(0, 10) }] }] });
      const outcomes = [check('CZ-001', 'open', 15, 12), check('CZ-002', 'fixed', 5, 0), ...ai('CZ-003'), check('CZ-004', 'fixed', 4, 0), ...ai('CZ-005', 'CZ-006'), ...judged('CZ-007', 'CZ-008', 'CZ-009', 'CZ-010'), { ...check('CZ-011', 'new', 0, 6), basis: 'new_barrier' as const }];
      const headline = headlineOf(run, result(), outcomes, { ...calm, resolved: 2, newIssues: 1, worseIssueIds: ['CZ-011'], gotWorse: true });
      expect(headline.title).toBe('2 of 3 re-checkable issues fixed');
      expect(headline.recheck).toBe("Barrier hits on the re-checkable issues fell from 24 to 12. 7 issues can't be re-checked by rules: 3 found by the AI simulation, 4 need your judgement. Run a new test on version 2 to check them.");
      expect(headline.detail).toBe('CZ-011 got worse.');
    });

    it('says the changes can\'t be re-checked when no targeted issue can be, naming only the reasons that apply', () => {
      const outcomes = ai(...ids);
      const headline = headlineOf(budi, result(), outcomes, { ...calm, resolved: 0 });
      expect(headline.title).toBe("Version 2's changes can't be re-checked by rules");
      expect(headline.recheck).toBe("11 issues can't be re-checked by rules: all found by the AI simulation. Run a new test on version 2 to check them.");
      expect(headline.tone).toBe('mixed');
    });

    it('keeps the fix count in the sentence under a barrier-led headline', () => {
      const outcomes = [check('CZ-001', 'fixed', 3, 0), ...judged(...ids.slice(1))];
      const barriers = { kind: 'modelled' as const, comparison: { before: { version: 1, households: 100, pctOfModelled: 1 }, after: { version: 2, households: 300, pctOfModelled: 3 }, modelledHouseholds: 10000, fewerHouseholds: -200, reductionPct: -200 } };
      const headline = headlineOf(budi, result(), outcomes, calm, barriers);
      expect(headline).toMatchObject({ barrierLed: true, tone: 'worse', detail: 'Version 2 fixed the re-checkable issue.' });
      expect(headline.recheck).toBe("Barrier hits on the re-checkable issues fell from 3 to 0. 10 issues can't be re-checked by rules: all need your judgement. Run a new test on version 2 to check them.");
      const none = headlineOf(budi, result(), judged(...ids), calm, barriers);
      expect(none.detail).toBe("Version 2's changes can't be re-checked by rules.");
    });

    it('words every other mix plainly: one reason, one issue, not replayed, hits that rose or stayed', () => {
      const three = project({ ...budi, versions: [budi.versions[0]!, { ...budi.versions[1]!, amendments: [{ ...budi.versions[1]!.amendments![0]!, addressesIssueIds: ['CZ-001', 'CZ-002', 'CZ-003'] }] }] });
      // All re-checkable issues fixed while one can't be re-checked: the title says re-checkable, the tone stays mixed.
      const allFixed = headlineOf(three, result(), [check('CZ-001', 'fixed', 2, 0), check('CZ-002', 'fixed', 1, 0), ...judged('CZ-003')], calm);
      expect(allFixed).toMatchObject({ title: 'Both re-checkable issues fixed', tone: 'mixed' });
      expect(allFixed.recheck).toBe("Barrier hits on the re-checkable issues fell from 3 to 0. 1 issue can't be re-checked by rules. It needs your judgement. Run a new test on version 2 to check it.");
      const none = headlineOf(three, result(), [check('CZ-001', 'open', 2, 5), check('CZ-002', 'open', 1, 1), unverified('CZ-003', 'not_replayed')], calm);
      expect(none.title).toBe('Version 2 fixed none of the 2 re-checkable issues');
      expect(none.recheck).toBe("Barrier hits on the re-checkable issues rose from 3 to 6. 1 issue can't be re-checked by rules. Its test citizens were not replayed in the retest. Run a new test on version 2 to check it.");
      const mixed = headlineOf(three, result(), [check('CZ-001', 'open', 2, 2), ...judged('CZ-002'), unverified('CZ-003', 'not_replayed')], calm);
      expect(mixed.title).toBe('Version 2 did not fix the re-checkable issue');
      expect(mixed.recheck).toBe("Barrier hits on the re-checkable issues stayed at 2. 2 issues can't be re-checked by rules: 1 needs your judgement, 1 not replayed in the retest. Run a new test on version 2 to check them.");
    });

    it('reads as before when every targeted issue was re-checked', () => {
      const outcomes = [outcome('CZ-001', 'fixed'), outcome('CZ-002', 'open')];
      const headline = headlineOf(project(), result(), outcomes, calm);
      expect(headline.title).toBe('1 of 2 targeted issues fixed');
      expect(headline.recheck).toBeUndefined();
    });
  });

  it('works verdicts out from the transitions for a retest saved before verdicts existed', () => {
    const legacy = result({
      transitions: [{ citizenId: 'A', before: 'blocked', after: 'route_open', kind: 'fixed', issueKeyBefore: '10:step:channel' }],
    });
    // Only CZ-001's barrier was seen before the change; the others were never re-checked, so they stay unverified.
    expect(retestOutcomes(project(), legacy).map((o) => [o.issueId, o.verdict])).toEqual([['CZ-001', 'fixed'], ['CZ-002', 'unverified'], ['CZ-003', 'unverified']]);
    expect(remainingIssueIds([outcome('CZ-001', 'fixed'), outcome('CZ-002', 'regression'), outcome('CZ-003', 'unverified')])).toEqual(['CZ-002', 'CZ-003']);
  });

  it('compares test citizens against version 1 over the citizens both share', () => {
    const first = result({ transitions: [
      { citizenId: 'A', before: 'blocked', after: 'blocked', kind: 'still_broken' },
      { citizenId: 'B', before: 'blocked', after: 'blocked', kind: 'still_broken' },
    ] });
    const latest = result({ fromVersion: 2, toVersion: 3, transitions: [
      { citizenId: 'A', before: 'blocked', after: 'route_open', kind: 'fixed' },
      { citizenId: 'B', before: 'blocked', after: 'blocked', kind: 'still_broken' },
      { citizenId: 'C', before: 'route_open', after: 'route_open', kind: 'still_works' },
    ] });
    expect(barrierViewOf(project({ retests: [first, latest] }), latest)).toEqual({
      kind: 'scenarios', comparison: { baselineVersion: 1, before: 2, after: 1, total: 2 },
    });
  });

  it('builds the whole scorecard', () => {
    const card = scorecardOf(project(), result({ issueOutcomes: [outcome('CZ-001', 'fixed'), outcome('CZ-002', 'open')] }));
    expect(card.summary).toMatchObject({ resolved: 1, remaining: 1 });
    expect(card.remaining).toEqual(['CZ-002']);
    expect(card.barriers).toBeUndefined();
  });
});
