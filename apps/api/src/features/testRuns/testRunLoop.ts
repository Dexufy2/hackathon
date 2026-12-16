import { cancellationRequested, workerJobId } from '../../services/durableJobs.js';
import { queueWork } from '../../services/workQueue.js';
import {
  computeImpactDelta, fail, groupIssues, measureCoverage, ok, runJourney, runStatisticalMicrosimulation, situationCells,
  type AiCall, type Citizen, type Issue, type PopulationImpact, type Project, type Result, type Run,
} from '@civic/core';
import { simulateCitizens } from '../../services/ai/citizenSimulator.js';
import { proposeEdgeCases } from '../../services/ai/testArchitect.js';
import { runLimits } from '../../services/appSettings.js';
import { type JobEvent, type JobListener } from '../../services/jobService.js';
import { loadProject, updateProject } from '../../services/projectStore.js';
import { judgeCases, mergeJudgements, pickUnclear, unclearCases, type Case, type Failure, type JudgedCase } from './judgementIssues.js';
import { checkReady, planRun, proposalsToCitizens, summariseLevels, type RunPlan } from './roundCitizens.js';
import { RUN_JOB, STILL_RUNNING, isTesting } from './testJobs.js';

// The test-run job. Round 1 tests citizens built by code, rounds 2 and 3 add the AI's edge cases, and journeys the
// policy leaves unclear get the AI's view. Only runJourney decides outcomes. The run keeps its own state and saves
// it through updateProject after every round, so a crash or a failed AI call keeps every finished journey.

interface PreviousImpact { version: number; impact: PopulationImpact }
interface RunState {
  plan: RunPlan; signal: AbortSignal; run: Run; previousImpact?: PreviousImpact; microsimDone: boolean;
  tested: Case[]; judged: JudgedCase[]; issues: Issue[]; calls: AiCall[]; savedCalls: number;
}
// fault is the failure kind that stopped the run early; a cancelled run has none.
interface Stop { reason: string; complete: boolean; stoppedRound?: number; fault?: string }

const MAX_ROUNDS = 3;
const JUDGE_LIMIT = 6;
// A new run replaces the suite, except people the officer added themselves (a planned 'officer' origin).
const KEPT_ORIGINS: readonly string[] = ['officer'];
const ALL_TESTED = 'All situations tested';
const ROUNDS_DONE = '3 rounds done';
const BUSY = 'The AI service is busy. Partial results are saved.';
const RUN_GONE = 'This test run no longer exists.';

/** Adds up what every AI call of the run cost, failed but billed attempts included. */
function spentUsd(state: RunState): number {
  return state.calls.reduce((sum, call) => sum + call.costUsd, 0);
}

/** Says why no AI call may start now: the run was cancelled or reached the cost cap. Nothing means one may. */
function checkGate(state: RunState): Failure | undefined {
  if (state.signal.aborted) return { ok: false, error: 'Cancelled', kind: 'cancelled' };
  if (spentUsd(state) >= runLimits.costCapUsd) return { ok: false, error: 'Cost limit reached', kind: 'cost_cap' };
  return undefined;
}

/** Keeps the issues this run still sees: those with witnesses, and wording issues, which never have any. */
export function liveIssues(issues: Issue[]): Issue[] {
  return issues.filter((issue) => issue.witnessIds.length > 0 || issue.kind === 'wording');
}

/** Finds a round's new citizens: round 1's were planned by code, later rounds ask the AI architect. */
async function findCitizens(state: RunState, round: number): Promise<Result<Citizen[]>> {
  const stopped = checkGate(state);
  if (stopped) return stopped;
  if (round === 1) return ok(state.plan.firstCitizens);
  const { plan } = state;
  const existing = summariseLevels(plan, state.tested.map((item) => item.citizen));
  const input = { model: plan.model, factors: plan.factors, uncovered: state.run.coverage.uncovered, issues: liveIssues(state.issues), existing };
  const proposed = await proposeEdgeCases(input, (call) => { state.calls.push(call); });
  if (!proposed.ok) return proposed;
  state.calls.push(proposed.data.call);
  return ok(proposalsToCitizens(proposed.data.data.citizens, plan, { round, idPrefix: `CZ-R${round}` }));
}

/** Walks each new citizen through the run's version with runJourney. */
function testCitizens(state: RunState, citizens: Citizen[]): void {
  const { model, version } = state.plan;
  state.tested.push(...citizens.map((citizen) => ({ citizen, journey: runJourney(model, version, citizen) })));
  state.run.journeys = state.tested.map((item) => item.journey);
}

/** Judges one person per new unclear key, at most 6 per run; returns the failure or stop that ended judging, if any. */
async function judgeNew(state: RunState): Promise<Failure | undefined> {
  const cases = pickUnclear(unclearCases(state.plan.model, state.tested), state.judged, JUDGE_LIMIT);
  const log = (call: AiCall): void => { state.calls.push(call); };
  const batch = await judgeCases({ model: state.plan.model, cases, beforeCall: () => checkGate(state), log });
  state.judged.push(...batch.judged);
  return batch.failure;
}

/** Regroups every journey of the run into issues, adds the judgements, measures coverage, and computes population impact. */
function refreshFindings(state: RunState, round: number): void {
  const { model, version, factors, mode, dataPack, states } = state.plan;
  // From the last round's register (the project's issues before round 1), with every journey so far: the ids
  // the run already gave, judgement ones included, are counted and kept, so an id never moves to another issue.
  const confirmed = groupIssues({ journeys: state.run.journeys, model, version, previous: state.issues });
  const unclear = unclearCases(model, state.tested);
  state.issues = mergeJudgements({ register: confirmed, judged: state.judged, unclear, version });
  state.run.coverage = measureCoverage(factors, model, state.tested.map((item) => item.citizen));
  if (mode === 'public' && dataPack && !state.microsimDone) {
    const impact = runStatisticalMicrosimulation({
      model,
      dataPack,
      states,
      seed: `${state.plan.projectId}:microsim`,
      version,
    });
    state.microsimDone = true;
    state.run.populationImpact = impact ?? undefined;
    state.run.impactDelta = impact && state.previousImpact
      ? computeImpactDelta(state.previousImpact.impact, impact, state.previousImpact.version, state.run.version)
      : undefined;
  }
  state.run.rounds = round;
}

/** Puts the run as it stands into the project: the run record, the suite, the issue register and new AI calls. */
function applyRun(project: Project, state: RunState, calls: AiCall[]): Project {
  const runs = project.runs.map((run) => (run.id === state.run.id ? state.run : run));
  const kept = project.suite.filter((citizen) => KEPT_ORIGINS.includes(citizen.origin));
  const suite = [...kept, ...state.tested.map((item) => item.citizen)];
  return { ...project, runs, suite, issues: state.issues, aiLog: [...project.aiLog, ...calls] };
}

/** Saves the run so far through the project's queue; AI calls already in the log are never added twice. */
async function saveRun(state: RunState): Promise<Result<Project>> {
  const calls = state.calls.slice(state.savedCalls);
  state.run.costUsd = spentUsd(state);
  const saved = await updateProject(state.plan.projectId, (project) => ok(applyRun(project, state, calls)));
  if (saved.ok) state.savedCalls += calls.length;
  return saved;
}

/** Builds a round's progress event: how many were tested, the issues by type, coverage and the Situation Map. */
function progressEvent(state: RunState, round: number): JobEvent {
  const citizens = state.tested.map((item) => item.citizen);
  const live = liveIssues(state.issues);
  const issues = { confirmed: live.filter((i) => i.type === 'confirmed').length, judgement: live.filter((i) => i.type === 'judgement').length };
  const cells = situationCells(state.plan.model, citizens, state.run.journeys);
  const data = { round, citizensTested: citizens.length, issues, coverage: state.run.coverage, situationCells: cells };
  return { type: 'progress', message: `Round ${round} done: ${citizens.length} citizens tested.`, data };
}

/** Turns a failure into the run's stop reason and records the round it stopped in; throttling gets one fixed sentence. */
function stopFor(failure: Failure, round: number): Stop {
  return { reason: failure.kind === 'throttled' ? BUSY : failure.error, complete: false, stoppedRound: round, fault: failure.kind ?? 'unknown' };
}

/** Decides whether the run ends after a round: every situation tested from round 2 on, or all 3 rounds played. */
function stopAfter(state: RunState, round: number): Stop | undefined {
  if (round >= 2 && state.run.coverage.uncovered.length === 0) return { reason: ALL_TESTED, complete: true };
  return round >= MAX_ROUNDS ? { reason: ROUNDS_DONE, complete: true } : undefined;
}

/** Plays one round and saves it; returns why the run stops after it, or nothing to play the next. */
async function playRound(state: RunState, round: number, emit: JobListener): Promise<Stop | undefined> {
  const found = await findCitizens(state, round);
  if (!found.ok) return stopFor(found, round);
  testCitizens(state, found.data);
  if (round === 1 && state.plan.mode === 'public' && found.data.some((citizen) => citizen.origin === 'stratified')) {
    const sim = await simulateCitizens({
      model: state.plan.model,
      cases: state.tested,
      beforeCall: () => checkGate(state),
      onSpend: (call) => { state.calls.push(call); },
      onProgress: (completed, total) => emit({
        type: 'progress',
        message: `Simulating ${completed} of ${total} citizens…`,
        data: { stage: 'simulating', completed, total },
      }),
    });
    state.tested = sim.cases;
    state.run.journeys = state.tested.map((item) => item.journey);
    state.calls.push(...sim.calls);
  }
  const judging = await judgeNew(state);
  refreshFindings(state, round);
  const saved = await saveRun(state);
  if (!saved.ok) return stopFor(saved, round);
  emit(progressEvent(state, round));
  return judging ? stopFor(judging, round) : stopAfter(state, round);
}

/** Plays rounds until one says the run stops; round 3 always does. */
async function playRounds(state: RunState, emit: JobListener): Promise<Stop> {
  for (let round = 1; ; round += 1) {
    if (await cancellationRequested()) return { reason: 'Cancelled', complete: false, stoppedRound: round };
    const stop = await playRound(state, round, emit);
    if (stop) return stop;
  }
}

/** Saves a new running run, numbered after the project's runs as they are then, and sets up the state rounds share. */
async function openRun(plan: RunPlan, signal: AbortSignal): Promise<Result<RunState>> {
  const run: Run = {
    ...(workerJobId() && { jobId: workerJobId() }),
    id: '', version: plan.version, status: 'running', rounds: 0, journeys: [], coverage: measureCoverage(plan.factors, plan.model, []),
    stopReason: '', startedAt: new Date().toISOString(), costUsd: 0,
  };
  const opened = await updateProject(plan.projectId, (project) => {
    run.id = `run-${project.runs.length + 1}`;
    return ok({ ...project, runs: [...project.runs, run] });
  });
  if (!opened.ok) return opened;
  const prior = [...opened.data.runs]
    .reverse()
    .find((candidate) => candidate.id !== run.id && candidate.status === 'done' && candidate.version !== plan.version && candidate.populationImpact);
  const previousImpact = prior?.populationImpact ? { version: prior.version, impact: prior.populationImpact } : undefined;
  return ok({ plan, signal, run, previousImpact, microsimDone: false, tested: [], judged: [], issues: opened.data.issues, calls: [], savedCalls: 0 });
}

/** Ends the run: done when it finished, incomplete when it stopped early; saves it and returns it. */
async function closeRun(state: RunState, stop: Stop): Promise<Result<Run>> {
  state.run.status = stop.complete ? 'done' : 'incomplete';
  state.run.stopReason = stop.reason;
  if (!stop.complete && stop.stoppedRound !== undefined) state.run.stoppedRound = stop.stoppedRound;
  const saved = await saveRun(state);
  return saved.ok ? ok(state.run) : saved;
}

/** Tests a project's latest confirmed version in up to 3 rounds, saving after each; gives the finished run. */
export async function runTest(project: Project, emit: JobListener, signal: AbortSignal): Promise<Result<Run>> {
  const played = await playTest(project, emit, signal);
  return played.ok ? ok(played.data.run) : played;
}

/** Plays a test and gives the saved run, with the failure kind that stopped it early, if any. */
async function playTest(project: Project, emit: JobListener, signal: AbortSignal): Promise<Result<{ run: Run; fault?: string }>> {
  const plan = await planRun(project);
  if (!plan.ok) return plan;
  const opened = await openRun(plan.data, signal);
  if (!opened.ok) return opened;
  const stop = await playRounds(opened.data, emit);
  const closed = await closeRun(opened.data, stop);
  return closed.ok ? ok({ run: closed.data, ...(stop.fault && { fault: stop.fault }) }) : closed;
}

/** The run job: tests the project and ends with the run's id, or with the plain reason no run could start. */
export async function runJob(project: Project, emit: JobListener, signal: AbortSignal): Promise<void> {
  const tested = await playTest(project, emit, signal);
  if (!tested.ok) return emit({ type: 'failed', message: tested.error, kind: tested.kind ?? 'unknown' });
  const { run, fault } = tested.data;
  emit({ type: 'done', data: { runId: run.id }, ...(fault && { fault }) });
}

/** Checks the project can be tested and starts the run job in the background; returns the job id. */
export async function startTestRun(projectId: string): Promise<Result<string>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const ready = checkReady(loaded.data);
  if (!ready.ok) return ready;
  // Checked after the last await, so two presses at once can never start two runs.
  if (await isTesting(projectId)) return fail(STILL_RUNNING, 'conflict');
  return queueWork(RUN_JOB, projectId, loaded.data, runJob);
}

/** Loads one saved run of a project. */
export async function loadRun(projectId: string, runId: string): Promise<Result<Run>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const run = loaded.data.runs.find((candidate) => candidate.id === runId);
  return run ? ok(run) : fail(RUN_GONE, 'not_found');
}
