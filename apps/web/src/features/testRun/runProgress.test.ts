import { describe, expect, it } from 'vitest';
import type { PopulationImpact, RunResponse as Run } from '@civic/core';
import type { JobEvent } from '@domain/jobs';
import { elapsedSeconds, latestSimulation, savedRoundStatuses, simulationProgress } from './runProgress';
import type { RunStanding } from './runView';

const RUNNING: RunStanding = { phase: 'running', jobRunning: true };

/** A saved run, running in round `rounds` by default. */
function run(change: Partial<Run> = {}): Run {
  return {
    id: 'run-1', version: 1, status: 'running', rounds: 0, journeys: [], coverage: { total: 0, covered: 0, noData: 0, uncovered: [] },
    stopReason: '', startedAt: '2026-12-08T02:00:00.000Z', ...change,
  };
}

/** Round 1's simulation progress event. */
function simulating(completed: number, total = 100): JobEvent {
  return { type: 'progress', message: 'Simulating', data: { stage: 'simulating', completed, total } };
}

/** A round's progress event. */
function round(n: number, citizensTested: number): JobEvent {
  return { type: 'progress', message: `Round ${n} done`, data: { round: n, citizensTested, issues: { confirmed: 0, judgement: 0 }, coverage: { total: 0, covered: 0, noData: 0, uncovered: [] }, situationCells: [] } };
}

/** The status of one stage. */
function stage(progress: ReturnType<typeof simulationProgress>, key: string) {
  return progress.stages.find((entry) => entry.key === key)?.status;
}

describe('simulationProgress', () => {
  it('starts initialising, with population preparation active and no fraction to show', () => {
    const progress = simulationProgress({ events: [], standing: RUNNING, run: undefined, mode: 'public' });
    expect(progress.state).toBe('initialising');
    expect(stage(progress, 'population')).toBe('active');
    expect(progress.measure).toBeUndefined();
    expect(progress.rounds).toEqual(['active', 'pending', 'pending']);
    expect(progress.ai.status).toBe('pending');
  });

  it('measures only the journeys the backend reports simulated in round 1', () => {
    const progress = simulationProgress({ events: [simulating(30), simulating(70)], standing: RUNNING, run: run(), mode: 'public' });
    expect(progress.measure).toEqual({ completed: 70, total: 100 });
    expect(stage(progress, 'population')).toBe('done');
    expect(stage(progress, 'initial')).toBe('active');
    expect(stage(progress, 'statistical')).toBe('pending');
    expect(progress.statistical).toBe('pending');
    expect(progress.ai).toMatchObject({ status: 'running', simulating: { completed: 70, total: 100 } });
  });

  it('runs the statistical estimate once every round 1 journey is simulated, with no fraction left to show', () => {
    const progress = simulationProgress({ events: [simulating(100)], standing: RUNNING, run: run(), mode: 'public' });
    expect(progress.measure).toBeUndefined();
    expect(stage(progress, 'initial')).toBe('done');
    expect(stage(progress, 'statistical')).toBe('active');
  });

  it('moves to round 2 once round 1 is saved, counting every citizen the run walked', () => {
    const saved = run({ rounds: 1, populationImpact: { sampleSize: 10_000 } as PopulationImpact });
    const progress = simulationProgress({ events: [simulating(100), round(1, 100)], standing: RUNNING, progress: { round: 1, citizensTested: 100 } as never, run: saved, mode: 'public' });
    expect(progress.round).toBe(2);
    expect(progress.rounds).toEqual(['done', 'active', 'pending']);
    expect(stage(progress, 'edge')).toBe('active');
    expect(progress.statistical).toBe('done');
    expect(progress.ai.evaluated).toBe(100);
  });

  it('never shows a statistical estimate for an uploaded list', () => {
    const progress = simulationProgress({ events: [], standing: RUNNING, run: run({ rounds: 1 }), mode: 'private' });
    expect(progress.statistical).toBe('not_used');
    expect(stage(progress, 'statistical')).toBe('not_used');
  });

  it('says it is reconnecting when the stream is lost, and consolidating once the job is done', () => {
    expect(simulationProgress({ events: [], standing: { ...RUNNING, notice: 'Lost touch' }, run: run({ rounds: 1 }) }).state).toBe('reconnecting');
    const finishing = simulationProgress({ events: [round(2, 124), { type: 'done', data: {} }], standing: RUNNING, progress: { round: 2, citizensTested: 124 } as never, run: run({ rounds: 2 }) });
    expect(finishing.state).toBe('finishing');
    expect(stage(finishing, 'consolidation')).toBe('active');
    expect(finishing.round).toBe(2);
  });
});

describe('latestSimulation', () => {
  it('clamps a reported count to its total and ignores other events', () => {
    expect(latestSimulation([simulating(120, 100), round(1, 100)])).toEqual({ completed: 100, total: 100 });
    expect(latestSimulation([round(1, 100)])).toBeUndefined();
  });
});

describe('savedRoundStatuses', () => {
  it('marks the rounds a finished run did not need as Not required', () => {
    expect(savedRoundStatuses(run({ status: 'done', rounds: 2 }))).toEqual(['done', 'done', 'not_required']);
  });

  it('marks the round a stopped run stopped in, and the rest as Not run', () => {
    expect(savedRoundStatuses(run({ status: 'incomplete', rounds: 1, stoppedRound: 2 }))).toEqual(['done', 'stopped', 'not_run']);
    expect(savedRoundStatuses(run({ status: 'incomplete', rounds: 0 }))).toEqual(['stopped', 'not_run', 'not_run']);
  });
});

describe('elapsedSeconds', () => {
  it('counts from the saved start, and is unknown before the run is saved', () => {
    expect(elapsedSeconds('2026-12-08T02:00:00.000Z', Date.parse('2026-12-08T02:01:05.000Z'))).toBe(65);
    expect(elapsedSeconds(undefined, Date.now())).toBeUndefined();
  });
});
