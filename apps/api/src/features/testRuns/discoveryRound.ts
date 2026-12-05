import {
  fail, groupIssues, measureCoverage, ok, runJourney,
  type AiCall, type Citizen, type PolicyVersion, type Project, type Result, type Run,
} from '@civic/core';
import { proposeEdgeCases } from '../../services/ai/testArchitect.js';
import { startJob, type JobListener } from '../../services/jobService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { planDiscovery, proposalsToCitizens, summariseLevels, type RunPlan } from './roundCitizens.js';
import { DISCOVER_JOB, STILL_RUNNING, isTesting } from './testJobs.js';
import { liveIssues } from './testRunLoop.js';

// "Look for new issues" after an edit: one AI architect round on the latest confirmed version. The architect sees what
// the test run's rounds see (rule text, factor levels, issue titles and counts), never a citizen's name, story, id or raw
// facts. Its people join the suite, the whole suite is replayed on the version with runJourney, and the confirmed issues
// regroup. Nobody is judged by the AI here, so "Needs your judgement" issues stay exactly as they are.

interface Found { plan: RunPlan; citizens: Citizen[]; calls: AiCall[]; startedAt: string }
interface DiscoveryRequest { projectId: string; version: number }

const DISCOVERED = 'Looked for new issues';
const NOT_LATEST = 'Look for new issues on the latest confirmed version.';
const CONFIRM_NEW = 'Confirm the new reading first.';
const NO_SUITE = 'Run the tests first.';
const RUN_GONE = 'This test run no longer exists.';

/** Checks a version can be searched: it is the latest confirmed version, and the suite has people in it. */
function checkDiscoverable(project: Project, versionNumber: number): Result<PolicyVersion> {
  const asked = project.versions.find((version) => version.number === versionNumber);
  if (asked && !asked.confirmedAt) return fail(CONFIRM_NEW, 'conflict');
  const latest = project.versions.filter((version) => version.confirmedAt).at(-1);
  if (!latest || latest.number !== versionNumber) return fail(NOT_LATEST, 'conflict');
  return project.suite.length > 0 ? ok(latest) : fail(NO_SUITE, 'conflict');
}

/** Finds the number after the highest suite id with the prefix, as in 3 after CZ-D2-0002, so ids never repeat. */
function nextNumber(suite: Citizen[], idPrefix: string): number {
  const ids = suite.map((citizen) => citizen.id).filter((id) => id.startsWith(`${idPrefix}-`));
  const numbers = ids.map((id) => Number(id.slice(idPrefix.length + 1))).filter(Number.isFinite);
  return Math.max(0, ...numbers) + 1;
}

/** Asks the architect once for at most 12 new people for the version; every billed call goes to calls. */
async function proposeNew(project: Project, plan: RunPlan, calls: AiCall[]): Promise<Result<Citizen[]>> {
  const { uncovered } = measureCoverage(plan.factors, plan.model, project.suite);
  const existing = summariseLevels(plan, project.suite);
  const input = { model: plan.model, factors: plan.factors, uncovered, issues: liveIssues(project.issues), existing };
  const proposed = await proposeEdgeCases(input, (call) => { calls.push(call); });
  if (!proposed.ok) return proposed;
  calls.push(proposed.data.call);
  const idPrefix = `CZ-D${plan.version}`;
  return ok(proposalsToCitizens(proposed.data.data.citizens, plan, { round: 1, idPrefix, first: nextNumber(project.suite, idPrefix) }));
}

/** Adds the new people to the suite as it is now, replays all of it on the version, regroups the confirmed issues
 * and saves the round as a run. */
function applyDiscovery(project: Project, found: Found): Result<Project> {
  const checked = checkDiscoverable(project, found.plan.version);
  if (!checked.ok) return checked;
  const { model, number: version } = checked.data;
  const suite = [...project.suite, ...found.citizens];
  const journeys = suite.map((citizen) => runJourney(model, version, citizen));
  // Judgement issues pass through groupIssues untouched; only a full test run regroups them.
  const issues = groupIssues({ journeys, model, version, previous: project.issues });
  const run: Run = {
    id: `run-${project.runs.length + 1}`, version, status: 'done', rounds: 1, journeys,
    coverage: measureCoverage(found.plan.factors, model, suite), stopReason: DISCOVERED, startedAt: found.startedAt,
    costUsd: found.calls.reduce((sum, call) => sum + call.costUsd, 0),
  };
  return ok({ ...project, suite, issues, runs: [...project.runs, run] });
}

/** Looks for new issues on the latest confirmed version and gives the saved run; a failed AI call saves only its spend. */
export async function discoverIssues(projectId: string, versionNumber: number, signal: AbortSignal): Promise<Result<Run>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const version = checkDiscoverable(loaded.data, versionNumber);
  if (!version.ok) return version;
  if (signal.aborted) return fail('Cancelled', 'cancelled');
  const plan = planDiscovery(loaded.data, version.data);
  const found: Found = { plan, citizens: [], calls: [], startedAt: new Date().toISOString() };
  const proposed = await proposeNew(loaded.data, plan, found.calls);
  const logged = await appendAiCalls(projectId, found.calls); // spend is saved even when the proposal fails
  if (!proposed.ok) return proposed;
  if (!logged.ok) return logged;
  found.citizens = proposed.data;
  const saved = await updateProject(projectId, (project) => applyDiscovery(project, found));
  if (!saved.ok) return saved;
  const run = saved.data.runs.at(-1);
  return run ? ok(run) : fail(RUN_GONE, 'not_found');
}

/** The discovery job: ends with the run's id, or with the plain reason no new people were tested. */
async function discoveryJob(request: DiscoveryRequest, emit: JobListener, signal: AbortSignal): Promise<void> {
  emit({ type: 'progress', message: 'Looking for new issues.' });
  const found = await discoverIssues(request.projectId, request.version, signal);
  if (!found.ok) return emit({ type: 'failed', message: found.error, kind: found.kind ?? 'unknown' });
  emit({ type: 'done', data: { runId: found.data.id } });
}

/** Checks the version can be searched and no test is going, then starts the discovery job; returns its job id. */
export async function startDiscovery(projectId: string, versionNumber: number): Promise<Result<string>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const version = checkDiscoverable(loaded.data, versionNumber);
  if (!version.ok) return version;
  // Checked after the last await, so two presses at once can never start two test jobs.
  if (isTesting(projectId)) return fail(STILL_RUNNING, 'conflict');
  const request = { projectId, version: versionNumber };
  return ok(startJob(DISCOVER_JOB, projectId, (emit, signal) => discoveryJob(request, emit, signal)));
}
