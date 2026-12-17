import { describe, expect, it } from 'vitest';
import type { Issue, IssueStatus, PolicyModel, PolicyVersion, ProjectResponse as Project, RetestResult, RunResponse as Run } from '@civic/core';
import { deriveStepStates, firstOpenStep } from './stepStates';

const AT = '2026-12-06T09:00:00.000Z';

/** Builds an empty project, then applies the given changes. */
function makeProject(changes: Partial<Project> = {}): Project {
  return {
    id: 'p1', name: 'SKAS 2026', createdAt: AT, isExample: false, versions: [], suite: [], runs: [], issues: [],
    retests: [], aiLog: [], approvals: [], ...changes,
  };
}

/** Builds a policy version, confirmed unless told otherwise. */
function version(number: number, confirmed = true): PolicyVersion {
  return { number, model: {} as PolicyModel, editedClauseIds: [], ...(confirmed ? { confirmedAt: AT } : {}) };
}

/** Builds a run with the given status and number of journeys. */
function run(status: Run['status'], journeyCount: number): Run {
  const journey = { citizenId: 'H1', version: 1, outcome: 'blocked' as const, steps: [] };
  return {
    id: 'r1', version: 1, status, rounds: 1, journeys: Array.from({ length: journeyCount }, () => journey),
    coverage: { total: 0, covered: 0, noData: 0, uncovered: [] },
    stopReason: '', startedAt: AT,
  };
}

/** Builds an issue with the given status. */
function issue(status: IssueStatus): Issue {
  return {
    id: 'CZ-001', key: '10:app', kind: 'no_route', severity: 'critical', type: 'confirmed', title: 'No way to acknowledge',
    clauseId: '10', witnessIds: ['H1'], firstSeenVersion: 1, status, history: [],
  };
}

/** Builds a retest from one version to the next. */
function retest(toVersion: number): RetestResult {
  return {
    fromVersion: toVersion - 1, toVersion, transitions: [], newIssueKeys: [],
    counts: { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 },
  };
}

const POPULATION = { mode: 'public' as const, states: ['SWK' as const] };
const TESTED = { versions: [version(1)], population: POPULATION, runs: [run('done', 3)] };

describe('deriveStepStates', () => {
  it('opens only Prepare when no project is open, whatever the current step', () => {
    expect(deriveStepStates(null, 'issues')).toEqual({
      prepare: 'ready', population: 'locked', test: 'locked', issues: 'locked', refine: 'locked', retest: 'locked', report: 'locked',
      explore: 'locked',
    });
  });

  it('opens Explore (step 8) with Report, never marks it done, and never starts an opened project there', () => {
    expect(deriveStepStates(makeProject({ versions: [version(1)], population: POPULATION }), 'prepare').explore).toBe('locked');
    expect(deriveStepStates(makeProject(TESTED), 'prepare').explore).toBe('ready');
    expect(deriveStepStates(makeProject(TESTED), 'explore').explore).toBe('current');
    const reported = makeProject({ ...TESTED, report: { markdown: '# Report', at: AT, summary: 'It works.' } });
    expect(deriveStepStates(reported, 'prepare').explore).toBe('ready');
    expect(firstOpenStep(reported)).toBe('report');
  });

  it('never locks Prepare, and marks it done once a version is confirmed', () => {
    expect(deriveStepStates(makeProject(), 'population').prepare).toBe('ready');
    expect(deriveStepStates(makeProject({ versions: [version(1, false)] }), 'population').prepare).toBe('ready');
    expect(deriveStepStates(makeProject({ versions: [version(1)] }), 'population').prepare).toBe('done');
  });

  it('locks Population until a version is confirmed, and marks it done once a population exists', () => {
    expect(deriveStepStates(makeProject({ versions: [version(1, false)] }), 'prepare').population).toBe('locked');
    expect(deriveStepStates(makeProject({ versions: [version(1)] }), 'prepare').population).toBe('ready');
    expect(deriveStepStates(makeProject({ versions: [version(1)], population: POPULATION }), 'prepare').population).toBe('done');
  });

  it('locks Test until a population exists, and marks it done once a run has finished with journeys', () => {
    expect(deriveStepStates(makeProject({ versions: [version(1)] }), 'prepare').test).toBe('locked');
    expect(deriveStepStates(makeProject({ versions: [version(1)], population: POPULATION }), 'prepare').test).toBe('ready');
    expect(deriveStepStates(makeProject(TESTED), 'prepare').test).toBe('done');
  });

  it('does not count a run that is still going, or one with no journeys, as completed', () => {
    const running = makeProject({ ...TESTED, runs: [run('running', 3)] });
    const empty = makeProject({ ...TESTED, runs: [run('incomplete', 0)] });
    for (const project of [running, empty]) {
      const states = deriveStepStates(project, 'prepare');
      expect([states.test, states.issues, states.report]).toEqual(['ready', 'locked', 'locked']);
    }
    expect(deriveStepStates(makeProject({ ...TESTED, runs: [run('incomplete', 2)] }), 'prepare').test).toBe('done');
  });

  it('locks Issues until a run has completed, and marks it done when no issue is new, open or reopened', () => {
    expect(deriveStepStates(makeProject(TESTED), 'prepare').issues).toBe('done');
    for (const status of ['new', 'open', 'reopened'] as const) {
      expect(deriveStepStates(makeProject({ ...TESTED, issues: [issue(status)] }), 'prepare').issues).toBe('ready');
    }
    expect(deriveStepStates(makeProject({ ...TESTED, issues: [issue('fixed')] }), 'prepare').issues).toBe('done');
  });

  it('marks Issues done once the fix round is retested, even with an issue still open, as fixing ends there', () => {
    const base = { ...TESTED, issues: [issue('open')] };
    expect(deriveStepStates(makeProject({ ...base, versions: [version(1), version(2)] }), 'prepare').issues).toBe('ready');
    const retested = makeProject({ ...base, versions: [version(1), version(2)], retests: [retest(2)] });
    expect(deriveStepStates(retested, 'prepare').issues).toBe('done');
    expect(firstOpenStep(retested)).toBe('report');
  });

  it('locks Refine until an issue exists, and marks it done once a version above 1 is confirmed', () => {
    expect(deriveStepStates(makeProject(TESTED), 'prepare').refine).toBe('locked');
    expect(deriveStepStates(makeProject({ ...TESTED, issues: [issue('open')] }), 'prepare').refine).toBe('ready');
    const drafted = makeProject({ ...TESTED, issues: [issue('open')], versions: [version(1), version(2, false)] });
    expect(deriveStepStates(drafted, 'prepare').refine).toBe('ready');
    const confirmed = makeProject({ ...TESTED, issues: [issue('open')], versions: [version(1), version(2)] });
    expect(deriveStepStates(confirmed, 'prepare').refine).toBe('done');
  });

  it('locks Retest until a version above 1 is confirmed, and marks it done when the last retest reached the newest one', () => {
    const base = { ...TESTED, issues: [issue('open')] };
    expect(deriveStepStates(makeProject({ ...base, versions: [version(1), version(2, false)] }), 'prepare').retest).toBe('locked');
    expect(deriveStepStates(makeProject({ ...base, versions: [version(1), version(2)] }), 'prepare').retest).toBe('ready');
    const retested = makeProject({ ...base, versions: [version(1), version(2)], retests: [retest(2)] });
    expect(deriveStepStates(retested, 'prepare').retest).toBe('done');
    const behind = makeProject({ ...base, versions: [version(1), version(2), version(3)], retests: [retest(2)] });
    expect(deriveStepStates(behind, 'prepare').retest).toBe('ready');
  });

  it('locks Report until a run has completed, and marks it done once the summary is written', () => {
    expect(deriveStepStates(makeProject({ versions: [version(1)], population: POPULATION }), 'prepare').report).toBe('locked');
    expect(deriveStepStates(makeProject(TESTED), 'prepare').report).toBe('ready');
    const written = makeProject({ ...TESTED, report: { markdown: '# Report', at: AT, summary: 'It works.' } });
    expect(deriveStepStates(written, 'prepare').report).toBe('done');
    const noSummary = makeProject({ ...TESTED, report: { markdown: '# Report', at: AT } });
    expect(deriveStepStates(noSummary, 'prepare').report).toBe('ready');
  });

  it('shows the current step as current, whether it is done or ready, but keeps a locked one locked', () => {
    const project = makeProject(TESTED);
    expect(deriveStepStates(project, 'prepare').prepare).toBe('current');
    expect(deriveStepStates(project, 'report').report).toBe('current');
    expect(deriveStepStates(project, 'refine').refine).toBe('locked');
  });
});

describe('firstOpenStep', () => {
  it('starts a new project at Prepare', () => {
    expect(firstOpenStep(makeProject())).toBe('prepare');
  });

  it('goes to the first step that is neither done nor locked', () => {
    expect(firstOpenStep(makeProject({ versions: [version(1)] }))).toBe('population');
    expect(firstOpenStep(makeProject({ ...TESTED, issues: [issue('open')] }))).toBe('issues');
  });

  it('skips a locked step, so a test with no issues opens the Report', () => {
    expect(firstOpenStep(makeProject(TESTED))).toBe('report');
  });

  it('opens the furthest step a finished project reached', () => {
    const finished = makeProject({
      ...TESTED, issues: [issue('fixed')], versions: [version(1), version(2)], retests: [retest(2)],
      report: { markdown: '# Report', at: AT, summary: 'Fixed.' },
    });
    expect(firstOpenStep(finished)).toBe('report');
  });
});
