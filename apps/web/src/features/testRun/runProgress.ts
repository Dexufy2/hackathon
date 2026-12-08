import type { Population, RunResponse as Run } from '@civic/core';
import type { JobEvent } from '@domain/jobs';
import { TEST_ROUNDS, type RoundProgress, type RunStanding } from './runView';

// What the simulation-in-progress panel shows, read only from what the backend actually reports: the job's events
// (one { stage: 'simulating', completed, total } event per Bedrock batch in round 1, one round event after each saved
// round, then done) and the saved run the screen reloads. The six stages map onto the API's run loop in its own order
// (apps/api/src/features/testRuns/testRunLoop.ts): round 1 builds the population, walks and simulates each citizen,
// then judges unclear cases and runs the 10,000-household estimate; rounds 2 and 3 ask the AI for edge cases; every
// round regroups the findings. The only measurable fraction is round 1's simulated journeys; everything else is shown
// as a stage with no percentage, never an invented one.

export type StageKey = 'population' | 'initial' | 'statistical' | 'edge' | 'further' | 'consolidation';
export type StageStatus = 'done' | 'active' | 'pending' | 'not_required' | 'not_run' | 'not_used';
export type RoundStatus = 'done' | 'active' | 'pending' | 'not_required' | 'not_run' | 'stopped';
export type EngineStatus = 'pending' | 'running' | 'done' | 'not_used' | 'unavailable';
export type LiveState = 'initialising' | 'running' | 'reconnecting' | 'finishing';

export const STAGE_ORDER: StageKey[] = ['population', 'initial', 'statistical', 'edge', 'further', 'consolidation'];

export interface Measure { completed: number; total: number }

export interface SimulationProgress {
  state: LiveState;
  /** The round being played, 1 to 3; the last one played once the job has ended. */
  round: number;
  stages: { key: StageKey; status: StageStatus }[];
  rounds: RoundStatus[];
  /** The one fraction the backend reports: round 1's simulated journeys. Missing means the bar is indeterminate. */
  measure?: Measure;
  statistical: EngineStatus;
  ai: { status: EngineStatus; evaluated: number; simulating?: Measure };
}

export interface ProgressInput {
  events: JobEvent[];
  standing: RunStanding;
  progress?: RoundProgress;
  run?: Run;
  mode?: Population['mode'];
}

/** Type guard for the API's citizen-simulation progress payload. */
function isSimulating(data: unknown): data is Measure & { stage: 'simulating' } {
  if (typeof data !== 'object' || data === null) return false;
  const value = data as Partial<Measure & { stage: string }>;
  return value.stage === 'simulating' && typeof value.completed === 'number' && typeof value.total === 'number';
}

/** The latest round 1 simulation count the job reported, clamped to its total. */
export function latestSimulation(events: JobEvent[]): Measure | undefined {
  const event = events.findLast((candidate) => candidate.type === 'progress' && isSimulating(candidate.data));
  if (!event || event.type !== 'progress' || !isSimulating(event.data)) return undefined;
  const total = Math.max(1, event.data.total);
  return { completed: Math.min(Math.max(0, event.data.completed), total), total };
}

/** The rounds played so far: the latest round event's, else the saved run's. */
function playedRounds(progress: RoundProgress | undefined, run: Run | undefined): number {
  return progress?.round ?? run?.rounds ?? 0;
}

/** A live round's status: played, being played, or still to come. */
function liveRoundStatus(round: number, played: number, current: number, finishing: boolean): RoundStatus {
  if (round <= played) return 'done';
  return round === current && !finishing ? 'active' : 'pending';
}

/** A stage that is one round: it follows that round's status. */
function roundStage(status: RoundStatus): StageStatus {
  if (status === 'stopped') return 'not_run';
  return status;
}

/** The statistical estimate's status: not used for an uploaded list, done once the saved run carries it, running
 * between round 1's simulation and its save, and pending before. */
function statisticalStatus(input: ProgressInput, played: number, simulation: Measure | undefined): EngineStatus {
  const { mode, run } = input;
  if (mode === 'private') return 'not_used';
  if (run?.populationImpact) return 'done';
  if (played >= 1) return run && run.rounds >= 1 ? 'unavailable' : 'running';
  return simulation && simulation.completed >= simulation.total ? 'running' : 'pending';
}

/** Turns the engine status into its stage's status. */
function statisticalStage(status: EngineStatus): StageStatus {
  if (status === 'running') return 'active';
  if (status === 'unavailable') return 'not_used';
  return status;
}

/** Reads where a live simulation stands from the job's events and the saved run. */
export function simulationProgress(input: ProgressInput): SimulationProgress {
  const { events, standing, progress, run } = input;
  const played = playedRounds(progress, run);
  const finishing = events.at(-1)?.type === 'done';
  const simulation = played === 0 ? latestSimulation(events) : undefined;
  const started = played > 0 || simulation !== undefined || (run?.journeys.length ?? 0) > 0;
  const current = finishing ? Math.max(1, played) : Math.min(played + 1, TEST_ROUNDS);
  const rounds = [1, 2, 3].map((round) => liveRoundStatus(round, played, current, finishing));
  const simulating = simulation !== undefined && simulation.completed < simulation.total;
  const statistical = statisticalStatus(input, played, simulation);

  const initial: StageStatus = (() => {
    if (played >= 1 || (simulation && !simulating)) return 'done';
    return simulating ? 'active' : 'pending';
  })();
  const stages: SimulationProgress['stages'] = [
    { key: 'population', status: started ? 'done' : 'active' },
    { key: 'initial', status: initial },
    { key: 'statistical', status: statisticalStage(statistical) },
    { key: 'edge', status: roundStage(rounds[1] ?? 'pending') },
    { key: 'further', status: roundStage(rounds[2] ?? 'pending') },
    { key: 'consolidation', status: finishing ? 'active' : 'pending' },
  ];

  const state: LiveState = (() => {
    if (standing.notice) return 'reconnecting';
    if (finishing) return 'finishing';
    return started ? 'running' : 'initialising';
  })();

  return {
    state,
    round: current,
    stages,
    rounds,
    ...(simulating && simulation ? { measure: simulation } : {}),
    statistical,
    ai: {
      status: finishing ? 'done' : started ? 'running' : 'pending',
      evaluated: progress?.citizensTested ?? run?.journeys.length ?? 0,
      ...(simulation ? { simulating: simulation } : {}),
    },
  };
}

/** The rounds of a finished or stopped run: played rounds are done; after a finished run the rest were not required,
 * after a stopped one the round it stopped in is marked stopped and the rest did not run. */
export function savedRoundStatuses(run: Run): RoundStatus[] {
  return [1, 2, 3].map((round) => {
    if (round <= run.rounds) return 'done';
    if (run.status === 'done') return 'not_required';
    const stoppedIn = run.stoppedRound ?? run.rounds + 1;
    return round === stoppedIn ? 'stopped' : 'not_run';
  });
}

/** Seconds since the run started, or undefined before it is saved. */
export function elapsedSeconds(startedAt: string | undefined, now: number): number | undefined {
  if (!startedAt) return undefined;
  const start = Date.parse(startedAt);
  return Number.isNaN(start) ? undefined : Math.max(0, (now - start) / 1000);
}
