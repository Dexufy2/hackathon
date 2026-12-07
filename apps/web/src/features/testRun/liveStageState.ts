import type { Run } from '@civic/core';
import type { StageStep } from '@components/StageLoader/StageLoader';
import type { JobEvent } from '@domain/jobs';
import { TEST_ROUNDS, headerOf, roundOf, type RoundProgress, type RunFigures, type RunStanding } from './runView';

// Builds the live StageLoader state for an active test run from real backend SSE progress events
// (simulating X of Y citizens, round completions, and saved run state).

interface SimulatingProgress {
  stage: 'simulating';
  completed: number;
  total: number;
}

export interface LiveTestStage {
  title: string;
  badge: string;
  statusText: string;
  progressPct?: number;
  steps: StageStep[];
}

export interface LiveStageInput {
  events: JobEvent[];
  standing: RunStanding;
  progress?: RoundProgress;
  figures: RunFigures | null;
  run?: Run;
}

/** Type guard for the API's citizen-simulation progress payload (`{ stage: 'simulating', completed, total }`). */
function isSimulatingProgress(data: unknown): data is SimulatingProgress {
  if (typeof data !== 'object' || data === null) return false;
  const value = data as Partial<SimulatingProgress>;
  return value.stage === 'simulating' && typeof value.completed === 'number' && typeof value.total === 'number';
}

/** Finds the latest Round 1 citizen-simulation progress event, if any. */
function latestSimulation(events: JobEvent[]): SimulatingProgress | undefined {
  for (const event of [...events].reverse()) {
    if (event.type === 'progress' && isSimulatingProgress(event.data)) return event.data;
  }
  return undefined;
}

/** Builds the 4 ordered simulation steps, live status line, and truthful percentage for the active run. */
export function buildLiveTestStage({ events, standing, progress, figures, run }: LiveStageInput): LiveTestStage {
  const activeRound = Math.max(1, roundOf(standing, progress, run));
  const playedRounds = progress?.round ?? run?.rounds ?? 0;
  const justFinished = events.at(-1)?.type === 'done';
  const sim = playedRounds === 0 ? latestSimulation(events) : undefined;
  const title = headerOf(standing, progress, run);
  const badge = `Round ${activeRound} of ${TEST_ROUNDS} · OpenDOSM + Nova 2 Lite`;

  if (justFinished) {
    return {
      title,
      badge,
      statusText: 'Test complete — loading verified findings…',
      progressPct: 100,
      steps: [
        { id: 'prepare', label: 'Prepare Malaysian household profiles from OpenDOSM', state: 'done' },
        { id: 'simulate', label: 'Simulate citizens with Amazon Nova 2 Lite', state: 'done' },
        { id: 'microsim', label: 'Estimate 10,000 households (statistical estimate) & review unclear clauses', state: 'done' },
        { id: 'edge_cases', label: 'Look for edge cases the first round missed (rounds 2–3)', detail: 'All rounds complete', state: 'done' },
      ],
    };
  }

  if (playedRounds >= 1) {
    const coverage = figures?.coverage;
    return {
      title,
      badge,
      statusText: activeRound >= TEST_ROUNDS
        ? `Testing final edge-case citizens in Round ${TEST_ROUNDS} of ${TEST_ROUNDS}…`
        : `Probing uncovered policy edge cases in Round ${activeRound} of ${TEST_ROUNDS}…`,
      progressPct: activeRound >= TEST_ROUNDS ? 88 : 72,
      steps: [
        { id: 'prepare', label: 'Prepare Malaysian household profiles from OpenDOSM', state: 'done' },
        {
          id: 'simulate',
          label: 'Simulate citizens with Amazon Nova 2 Lite',
          detail: 'Round 1 complete',
          state: 'done',
        },
        {
          id: 'microsim',
          label: 'Estimate 10,000 households (statistical estimate) & review unclear clauses',
          detail: coverage ? `${coverage.covered} of ${coverage.total} situations covered` : undefined,
          state: 'done',
        },
        {
          id: 'edge_cases',
          label: 'Look for edge cases the first round missed (rounds 2–3)',
          detail: activeRound >= TEST_ROUNDS ? 'Final pass — Round 3 of 3' : 'Probing gaps — Round 2 of 3',
          state: 'active',
        },
      ],
    };
  }

  if (sim) {
    const total = Math.max(1, sim.total);
    const completed = Math.min(sim.completed, total);
    const doneSimulating = completed >= total;
    return {
      title,
      badge,
      statusText: doneSimulating
        ? 'Estimating 10,000 households (statistical estimate) and reviewing unclear clauses…'
        : `Simulating ${completed} of ${total} citizens with Amazon Nova 2 Lite…`,
      progressPct: doneSimulating ? 62 : Math.round(12 + (completed / total) * 43),
      steps: [
        { id: 'prepare', label: 'Prepare Malaysian household profiles from OpenDOSM', detail: `${total} profiles ready`, state: 'done' },
        {
          id: 'simulate',
          label: 'Simulate citizens with Amazon Nova 2 Lite',
          detail: doneSimulating ? `${total} citizens simulated` : `${completed} / ${total} citizens simulated`,
          state: doneSimulating ? 'done' : 'active',
        },
        {
          id: 'microsim',
          label: 'Estimate 10,000 households (statistical estimate) & review unclear clauses',
          detail: doneSimulating ? 'Evaluating 10,000 weighted households and reviewing unclear clauses' : undefined,
          state: doneSimulating ? 'active' : 'pending',
        },
        { id: 'edge_cases', label: 'Look for edge cases the first round missed (rounds 2–3)', state: 'pending' },
      ],
    };
  }

  return {
    title,
    badge,
    statusText: 'Preparing Malaysian household profiles from OpenDOSM for Round 1 of 3…',
    steps: [
      {
        id: 'prepare',
        label: 'Prepare Malaysian household profiles from OpenDOSM',
        detail: 'Sampling stratified Malaysian households across selected states',
        state: 'active',
      },
      { id: 'simulate', label: 'Simulate citizens with Amazon Nova 2 Lite', state: 'pending' },
      { id: 'microsim', label: 'Estimate 10,000 households (statistical estimate) & review unclear clauses', state: 'pending' },
      { id: 'edge_cases', label: 'Look for edge cases the first round missed (rounds 2–3)', state: 'pending' },
    ],
  };
}
