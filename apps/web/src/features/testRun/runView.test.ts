import { describe, expect, it } from 'vitest';
import type { Issue, Run } from '@civic/core';
import type { JobEvent } from '@domain/jobs';
import { figuresOf, headerOf, latestProgress, latestProgressEvent, roundOf, standingOf, verdictFactsOf, type RunSources } from './runView';

const COVERAGE = { total: 52, covered: 46, noData: 5, uncovered: [] };

/** A saved run with no journeys unless given. */
function runOf(change: Partial<Run> = {}): Run {
  return { id: 'run-1', version: 1, status: 'done', rounds: 2, journeys: [], coverage: COVERAGE, stopReason: '', startedAt: '', costUsd: 0, ...change };
}

/** One issue of the given type, with or without test citizens. */
function issueOf(type: Issue['type'], witnessIds: string[], kind: Issue['kind'] = 'no_route'): Issue {
  return { id: 'CZ-1', key: 'k', kind, severity: 'critical', type, title: 't', clauseId: '10', witnessIds, firstSeenVersion: 1, status: 'open', history: [] };
}

const progress = (round: number): JobEvent => ({
  type: 'progress', message: `Round ${round} done`,
  data: { round, citizensTested: 10, issues: { confirmed: 2, judgement: 1 }, coverage: COVERAGE, situationCells: [] },
});

const sources = (change: Partial<RunSources>): RunSources => ({ events: [], live: false, citizens: [], issues: [], ...change });

describe('standingOf', () => {
  it('reads a failed job as incomplete, with its message as the reason, whatever the saved run says', () => {
    const failed: JobEvent = { type: 'failed', kind: 'unknown', message: 'The run could not be saved.' };
    expect(standingOf({ events: [failed], live: true, run: runOf() })).toEqual({ phase: 'incomplete', stopReason: 'The run could not be saved.', jobRunning: false });
  });

  it('lets the saved run decide when the connection is lost, since the run may still be going, and says so', () => {
    const lost: JobEvent = { type: 'failed', kind: 'connection_lost', message: 'Lost touch' };
    expect(standingOf({ events: [lost], live: true, run: runOf({ status: 'running' }) })).toEqual({ phase: 'running', jobRunning: false, notice: 'Lost touch' });
    expect(standingOf({ events: [lost], live: true, run: runOf({ status: 'incomplete', stopReason: 'Stopped' }) })).toMatchObject({ phase: 'incomplete', stopReason: 'Stopped' });
  });

  it('keeps a followed job running until it ends, even before its first event', () => {
    expect(standingOf({ events: [], live: true, run: runOf({ status: 'incomplete' }) })).toEqual({ phase: 'running', jobRunning: true });
  });

  it('waits for the saved run once the job is done, without offering Stop', () => {
    expect(standingOf({ events: [{ type: 'done' }], live: true, run: runOf({ status: 'running' }) })).toEqual({ phase: 'running', jobRunning: false });
    expect(standingOf({ events: [{ type: 'done' }], live: true, run: runOf({ status: 'done' }) }).phase).toBe('done');
  });

  it("reads a saved run on its own: incomplete with its stop reason, done, running, or nothing yet", () => {
    expect(standingOf({ events: [], live: false, run: runOf({ status: 'incomplete', stopReason: 'Cancelled' }) })).toMatchObject({ phase: 'incomplete', stopReason: 'Cancelled' });
    expect(standingOf({ events: [], live: false, run: runOf({ status: 'done' }) }).phase).toBe('done');
    expect(standingOf({ events: [], live: false, run: runOf({ status: 'running' }) })).toEqual({ phase: 'running', jobRunning: false });
    expect(standingOf({ events: [], live: false })).toEqual({ phase: 'empty', jobRunning: false });
  });
});

describe('roundOf', () => {
  it('names the round being played while the run goes on, at most round 3', () => {
    expect(roundOf({ phase: 'running', jobRunning: true }, latestProgress([progress(1)]), undefined)).toBe(2);
    expect(roundOf({ phase: 'running', jobRunning: true }, latestProgress([progress(3)]), undefined)).toBe(3);
    expect(roundOf({ phase: 'running', jobRunning: false }, undefined, runOf({ status: 'running', rounds: 0 }))).toBe(1);
  });

  it('names the last round played once the run has ended, or none before any', () => {
    expect(roundOf({ phase: 'done', jobRunning: false }, undefined, runOf({ rounds: 2 }))).toBe(2);
    expect(roundOf({ phase: 'incomplete', jobRunning: false }, undefined, undefined)).toBe(0);
  });
});

describe('latestProgress', () => {
  it('skips a progress event whose data is not a round', () => {
    expect(latestProgress([progress(1), { type: 'progress', message: 'Looking for new issues.' }])?.round).toBe(1);
    expect(latestProgress([{ type: 'progress', message: 'x', data: { round: 'two' } }])).toBeUndefined();
  });

  it('gives way to the saved run when a replayed round is behind it, and keeps a round level with it', () => {
    expect(latestProgress([progress(1)], runOf({ status: 'running', rounds: 2 }))).toBeUndefined();
    expect(latestProgressEvent([progress(1)], runOf({ status: 'running', rounds: 2 }))).toBeUndefined();
    expect(latestProgress([progress(2)], runOf({ status: 'running', rounds: 2 }))?.round).toBe(2);
    expect(latestProgressEvent([progress(2)], runOf({ status: 'running', rounds: 2 }))).toEqual(progress(2));
  });
});

describe('headerOf', () => {
  it('names the round being played, says a finished test is finished, and names the round a stopped test stopped in', () => {
    expect(headerOf({ phase: 'running', jobRunning: true }, latestProgress([progress(1)]), undefined)).toBe('Round 2 of 3: looking for edge cases');
    expect(headerOf({ phase: 'done', jobRunning: false }, undefined, runOf({ rounds: 2 }))).toBe('Test finished');
    expect(headerOf({ phase: 'incomplete', jobRunning: false }, undefined, runOf({ status: 'incomplete', rounds: 1, stoppedRound: 1 }))).toBe('Test stopped in round 1 of 3');
    expect(headerOf({ phase: 'incomplete', jobRunning: false }, undefined, runOf({ status: 'incomplete', rounds: 2, stoppedRound: 2 }))).toBe('Test stopped in round 2 of 3');
    expect(headerOf({ phase: 'incomplete', jobRunning: false }, undefined, runOf({ status: 'incomplete', rounds: 1 }))).toBe('Test stopped in round 2 of 3');
    expect(headerOf({ phase: 'incomplete', jobRunning: false }, undefined, runOf({ status: 'incomplete', rounds: 3 }))).toBe('Test stopped in round 3 of 3');
    expect(headerOf({ phase: 'incomplete', jobRunning: false }, undefined, undefined)).toBe('Test stopped in round 1 of 3');
    expect(headerOf({ phase: 'empty', jobRunning: false }, undefined, undefined)).toBe('Situations tested');
  });
});

describe('figuresOf', () => {
  it("takes the latest round's figures and the saved run's cost", () => {
    const figures = figuresOf(sources({ events: [progress(1)], run: runOf({ costUsd: 0.2 }) }), latestProgress([progress(1)]));
    expect(figures).toEqual({ coverage: COVERAGE, citizensTested: 10, issues: { confirmed: 2, judgement: 1 }, costUsd: 0.2 });
  });

  it('counts the issues a saved run still sees: those with test citizens, and wording issues', () => {
    const journey = { citizenId: 'H1', version: 1, outcome: 'blocked' as const, steps: [] };
    const issues = [issueOf('confirmed', ['H1']), issueOf('confirmed', []), issueOf('judgement', ['H2']), issueOf('confirmed', [], 'wording')];
    expect(figuresOf(sources({ run: runOf({ journeys: [journey] }), issues }), undefined)?.issues).toEqual({ confirmed: 2, judgement: 1 });
  });

  it("counts no issues for a run that has tested no one yet, and nothing at all with no run", () => {
    expect(figuresOf(sources({ run: runOf(), issues: [issueOf('confirmed', ['H1'])] }), undefined)?.issues).toEqual({ confirmed: 0, judgement: 0 });
    expect(figuresOf(sources({}), undefined)).toBeNull();
  });
});

describe('verdictFactsOf', () => {
  it('includes blockedPct only for statistical_microsimulation and counts live/wording issues and critical ones', () => {
    const baseRun = runOf({
      version: 2,
      populationImpact: {
        sampleSize: 10_000,
        method: 'statistical_microsimulation',
        totalHouseholds: 500_000,
        statesIncluded: ['SWK'],
        dataYear: 2024,
        overall: {
          eligible: { pct: 50, households: 250_000, sampleCount: 5000 },
          blocked: { pct: 18.4, households: 92_000, sampleCount: 1840 },
          notCovered: { pct: 31.6, households: 158_000, sampleCount: 3160 },
          unclear: { pct: 0, households: 0, sampleCount: 0 },
        },
        byState: [],
        vulnerableGroups: [],
      },
    });
    const issues: Issue[] = [
      { ...issueOf('confirmed', ['H1']), severity: 'critical' },
      { ...issueOf('judgement', []), kind: 'wording', severity: 'medium' },
      { ...issueOf('confirmed', []), kind: 'no_route', severity: 'critical' }, // no witnesses and not wording -> ignored
    ];
    expect(verdictFactsOf(baseRun, issues)).toEqual({ version: 2, blockedPct: 18.4, issues: 2, critical: 1 });

    const nonMicrosimRun = runOf({
      version: 1,
      populationImpact: { ...baseRun.populationImpact!, method: 'sample' as never },
    });
    expect(verdictFactsOf(nonMicrosimRun, [])).toEqual({ version: 1, blockedPct: undefined, issues: 0, critical: 0 });
  });
});
