import { situationCells, type Citizen, type CoverageReport, type Issue, type PolicyModel, type Run } from '@civic/core';
import { testRunWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import type { SituationCell } from '@domain/situation';

// How the Test screen reads a test run: where it stands, which round it is on, its counts and its Situation Map.
// A followed job's events are the newest word, so they come first; the saved run fills in the rest, and stands alone
// when no job is followed. The API sends one progress event per round (apps/api/.../testRuns/testRunLoop.ts).
// A run that stops early (signed out, budget used up, stopped by the officer) is saved incomplete with its stopReason
// and the job still ends done; only a run that could not start or save ends in a failed event. A lost connection is
// different: useJobEvents gives up on the stream, but the run may well be going on, so the saved run decides.

/** Rounds a test run plays at most, as the API's run loop does. */
export const TEST_ROUNDS = 3;

/** The failed event's kind when useJobEvents gives up on the stream, not on the job. */
export const CONNECTION_LOST = 'connection_lost';

export type RunPhase = 'empty' | 'running' | 'done' | 'incomplete';

export interface IssueCounts { confirmed: number; judgement: number }

/** A finished run's headline facts: its version, the blocked share when the household estimate ran, and its issues. */
export interface VerdictFacts { version: number; blockedPct?: number; issues: number; critical: number }

/** What one round's progress event carries. */
export interface RoundProgress {
  round: number;
  citizensTested: number;
  issues: IssueCounts;
  coverage: CoverageReport;
  situationCells: SituationCell[];
}

/** Where the run stands; jobRunning is true only while a followed job has not ended, which is when it can be stopped.
 * notice says the stream was lost, while the saved run says where the test is. */
export interface RunStanding { phase: RunPhase; stopReason?: string; jobRunning: boolean; notice?: string }

/** The counters' figures. Coverage is missing only when a job reports nothing yet and no run is saved. */
export interface RunFigures { coverage?: CoverageReport; citizensTested: number; issues: IssueCounts; costUsd: number }

/** What the screen has to go on: the followed job's events, whether one is followed, and the project's saved state. */
export interface RunSources {
  events: JobEvent[];
  live: boolean;
  run?: Run;
  citizens: Citizen[];
  model?: PolicyModel;
  issues: Issue[];
}

/** Works out where the run stands: a failed job or a run saved incomplete is incomplete; a job not yet saved runs on.
 * A lost connection leaves it to the saved run, with a notice. */
export function standingOf({ events, live, run }: Pick<RunSources, 'events' | 'live' | 'run'>): RunStanding {
  const last = events.at(-1);
  if (last?.type === 'failed' && last.kind !== CONNECTION_LOST) return { phase: 'incomplete', stopReason: last.message, jobRunning: false };
  if (last?.type === 'failed') return { ...savedStanding(run, live), notice: last.message };
  if (live && last?.type !== 'done') return { phase: 'running', jobRunning: true };
  return savedStanding(run, live);
}

/** Where the saved run alone puts the test: a run still going (followed by reloads), or a job that has ended before
 * its run was reloaded, reads as running. */
function savedStanding(run: Run | undefined, live: boolean): RunStanding {
  if (run?.status === 'incomplete') return { phase: 'incomplete', stopReason: run.stopReason, jobRunning: false };
  if (run?.status === 'done') return { phase: 'done', jobRunning: false };
  return { phase: run || live ? 'running' : 'empty', jobRunning: false };
}

/** Reads the latest round's progress from the job's events; nothing before the first round ends, nor when the saved
 * run is further on, as when a returning screen gets the job's history replayed. */
export function latestProgress(events: JobEvent[], run?: Run): RoundProgress | undefined {
  for (const event of [...events].reverse()) {
    if (event.type === 'progress' && isRoundProgress(event.data)) return isBehind(event.data, run) ? undefined : event.data;
  }
  return undefined;
}

/** The latest progress event itself, for the running line: "Round 2 done: 38 citizens tested."; none when its round is
 * behind the saved run. */
export function latestProgressEvent(events: JobEvent[], run?: Run): JobEvent | undefined {
  const event = events.findLast((candidate) => candidate.type === 'progress');
  const behind = event?.type === 'progress' && isRoundProgress(event.data) && isBehind(event.data, run);
  return behind ? undefined : event;
}

/** Tells whether a round's progress is older than the rounds the saved run already holds. */
function isBehind(progress: RoundProgress, run: Run | undefined): boolean {
  return run !== undefined && progress.round < run.rounds;
}

/** Gives the round the header names: the one being played while the run goes on, else the last one played; 0 for none. */
export function roundOf(standing: RunStanding, progress: RoundProgress | undefined, run: Run | undefined): number {
  const played = progress?.round ?? run?.rounds ?? 0;
  const goingOn = standing.phase === 'running' && (standing.jobRunning || run?.status === 'running');
  return goingOn ? Math.min(played + 1, TEST_ROUNDS) : played;
}

/** The map panel's title: the round being played, "Test finished", or the round a stopped test stopped in. Falls back
 * to the round after the last saved one for runs saved before stoppedRound existed. */
export function headerOf(standing: RunStanding, progress: RoundProgress | undefined, run: Run | undefined): string {
  if (standing.phase === 'done') return testRunWords.finishedHeader;
  if (standing.phase !== 'incomplete') return testRunWords.roundHeader(roundOf(standing, progress, run), TEST_ROUNDS);
  const played = progress?.round ?? run?.rounds ?? 0;
  return testRunWords.stoppedHeader(run?.stoppedRound ?? Math.min(played + 1, TEST_ROUNDS), TEST_ROUNDS);
}

/** Picks the Situation Map's cells: the latest progress event's, else those worked out from the saved run. */
export function cellsOf(sources: RunSources, progress: RoundProgress | undefined): SituationCell[] {
  if (progress) return progress.situationCells;
  const { run, model, citizens } = sources;
  return run && model ? situationCells(model, citizens, run.journeys) : [];
}

/** Tells whether any cell has a tested citizen in it. */
export function hasTestedCell(cells: SituationCell[]): boolean {
  return cells.some((cell) => cell.count > 0);
}

/** Gathers the counters: the latest round's figures, else the saved run's; null when there is nothing to count yet. */
export function figuresOf(sources: RunSources, progress: RoundProgress | undefined): RunFigures | null {
  const { run } = sources;
  if (!progress && !run) return null;
  const costUsd = run?.costUsd ?? 0;
  if (progress) return { coverage: progress.coverage, citizensTested: progress.citizensTested, issues: progress.issues, costUsd };
  const tested = run?.journeys.length ?? 0;
  // A run that has tested no one yet sees no issues; the register still holds the previous run's until round 1 ends.
  const issues = tested > 0 ? countIssues(sources.issues) : { confirmed: 0, judgement: 0 };
  return { coverage: run?.coverage, citizensTested: tested, issues, costUsd };
}

/** Counts the issues a run still sees, by type: those with test citizens, and wording issues, which never have any. */
function countIssues(issues: Issue[]): IssueCounts {
  const live = issues.filter((issue) => issue.witnessIds.length > 0 || issue.kind === 'wording');
  return {
    confirmed: live.filter((issue) => issue.type === 'confirmed').length,
    judgement: live.filter((issue) => issue.type === 'judgement').length,
  };
}

/** Checks a progress event's data has a round's shape before the screen trusts it. */
function isRoundProgress(data: unknown): data is RoundProgress {
  if (typeof data !== 'object' || data === null) return false;
  const value = data as Partial<RoundProgress>;
  return typeof value.round === 'number' && typeof value.citizensTested === 'number' && Array.isArray(value.situationCells)
    && typeof value.coverage === 'object' && value.coverage !== null && typeof value.issues === 'object' && value.issues !== null;
}

/** Gathers the verdict line's facts for a finished run: its version, the blocked share when the household estimate
 * ran, and the issues it still sees with how many are critical. */
export function verdictFactsOf(run: Run, issues: Issue[]): VerdictFacts {
  const live = issues.filter((issue) => issue.witnessIds.length > 0 || issue.kind === 'wording');
  return {
    version: run.version,
    blockedPct: run.populationImpact?.method === 'statistical_microsimulation' ? run.populationImpact.overall.blocked.pct : undefined,
    issues: live.length,
    critical: live.filter((issue) => issue.severity === 'critical').length,
  };
}
