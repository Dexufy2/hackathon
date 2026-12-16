import { queueWork, runningJob } from '../../services/workQueue.js';
import {
  fail, ok, runJourney,
  type AiCall, type Clause, type FixSuggestion, type Issue, type Journey, type PolicyVersion, type Project, type Result, type RetestResult,
  type Severity,
} from '@civic/core';
import { proposeFix } from '../../services/ai/fixProposer.js';
import { answerAboutIssue, type IssueAnswer, type Witness } from '../../services/ai/issueExplainer.js';
import { type JobListener } from '../../services/jobService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { buildImpactWriter } from './issueImpact.js';

// The Issues screen's work: list issues with their impact line, open one with its witnesses, ask the AI about it, ask the
// AI for a fix, and mark it fixed. Outcomes come only from runJourney; the AI's answers and fixes are only shown or
// stored as suggestions. Every write goes through updateProject, and every billed AI call reaches the AI log.

export type ListedIssue = Issue & { impact?: string };
export interface IssueDetail { issue: Issue; clause: Clause | null; witnesses: Witness[]; suggestion?: FixSuggestion }
interface IssueContext { project: Project; issue: Issue; version: PolicyVersion }

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, medium: 1, low: 2 };
const NOT_CONFIRMED = 'Confirm the policy reading first.';
const ISSUE_GONE = 'This issue no longer exists.';
const CLAUSE_GONE = 'This clause is no longer in the policy.';
const FIX_RUNNING = 'A fix suggestion is already being written. Wait for it to finish.';
const RETEST_BLOCKED = 'Retest first. Some citizens are still blocked by this clause.';
const RETEST_UNCLEAR = 'Retest first. Some citizens still get an unclear result from this clause.';
const REWORD_FIRST = 'Reword the clause first. It still reads as unclear.';

/** Finds a project's latest confirmed version, or asks for a confirmed reading first. */
function confirmedVersion(project: Project): Result<PolicyVersion> {
  const version = project.versions.filter((v) => v.confirmedAt).at(-1);
  return version ? ok(version) : fail(NOT_CONFIRMED, 'conflict');
}

/** Finds one issue of a project by its id. */
function findIssue(project: Project, issueId: string): Result<Issue> {
  const issue = project.issues.find((candidate) => candidate.id === issueId);
  return issue ? ok(issue) : fail(ISSUE_GONE, 'not_found');
}

/** Loads a project, one of its issues and its latest confirmed version. */
async function loadIssueContext(projectId: string, issueId: string): Promise<Result<IssueContext>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const issue = findIssue(loaded.data, issueId);
  if (!issue.ok) return issue;
  const version = confirmedVersion(loaded.data);
  return version.ok ? ok({ project: loaded.data, issue: issue.data, version: version.data }) : version;
}

/** Gives each witness still in the suite its journey on a version: the one the latest test run of that version saved,
 * which keeps the practical barrier the AI simulation found, else a replay with runJourney. Ids no longer in the suite
 * are skipped. */
function replayWitnesses({ project, issue, version }: IssueContext): Witness[] {
  const saved = savedJourneys(project, version.number);
  return issue.witnessIds.flatMap((id) => {
    const citizen = project.suite.find((candidate) => candidate.id === id);
    if (!citizen) return [];
    return [{ citizen, journey: saved.get(id) ?? runJourney(version.model, version.number, citizen) }];
  });
}

/** Maps each citizen to their journey in the latest test run of a version; empty when that version was never run. */
function savedJourneys(project: Project, versionNumber: number): Map<string, Journey> {
  const run = project.runs.filter((candidate) => candidate.version === versionNumber && candidate.status !== 'running').at(-1);
  return new Map((run?.journeys ?? []).map((journey) => [journey.citizenId, journey]));
}

/** Sorts issues by severity, critical first, then by id. */
function sortIssues(issues: Issue[]): Issue[] {
  const byId = (a: Issue, b: Issue): number => a.id.localeCompare(b.id, 'en', { numeric: true });
  return [...issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || byId(a, b));
}

/** Lists a project's issues, most severe first; in public mode a blocking issue carries its impact line. */
export async function listIssues(projectId: string): Promise<Result<ListedIssue[]>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const impactOf = await buildImpactWriter(loaded.data);
  return ok(sortIssues(loaded.data.issues).map((issue) => {
    const impact = impactOf(issue);
    return impact ? { ...issue, impact } : issue;
  }));
}

/** Opens one issue: its clause, its witnesses' journeys on the latest confirmed version, and its latest fix suggestion. */
export async function loadIssueDetail(projectId: string, issueId: string): Promise<Result<IssueDetail>> {
  const context = await loadIssueContext(projectId, issueId);
  if (!context.ok) return context;
  const { project, issue, version } = context.data;
  const clause = version.model.clauses.find((candidate) => candidate.id === issue.clauseId) ?? null;
  const suggestion = project.fixSuggestions?.find((candidate) => candidate.issueId === issueId);
  const detail = { issue, clause, witnesses: replayWitnesses(context.data) };
  return ok(suggestion ? { ...detail, suggestion } : detail);
}

/** Answers the officer's question from the issue's clause and witnesses; every billed AI call goes to the log. */
export async function askAboutIssue(projectId: string, issueId: string, question: string): Promise<Result<IssueAnswer>> {
  const context = await loadIssueContext(projectId, issueId);
  if (!context.ok) return context;
  const { issue, version } = context.data;
  const clause = version.model.clauses.find((candidate) => candidate.id === issue.clauseId);
  if (!clause) return fail(CLAUSE_GONE, 'not_found');
  const calls: AiCall[] = [];
  const input = { model: version.model, issue, clause, witnesses: replayWitnesses(context.data), question };
  const asked = await answerAboutIssue(input, (call) => { calls.push(call); });
  if (asked.ok) calls.push(asked.data.call);
  const logged = await appendAiCalls(projectId, calls); // spend is saved even when the answer fails
  if (!asked.ok) return asked;
  return logged.ok ? ok(asked.data.data) : logged;
}

/** Keeps a fix suggestion on the project, replacing any earlier one for the same issue, and adds the AI calls to the log. */
function storeSuggestion(project: Project, suggestion: FixSuggestion, calls: AiCall[]): Project {
  const others = (project.fixSuggestions ?? []).filter((candidate) => candidate.issueId !== suggestion.issueId);
  return { ...project, fixSuggestions: [...others, suggestion], aiLog: [...project.aiLog, ...calls] };
}

/** Asks the AI for a fix and stores it as a suggestion, never as a version; gives the stored suggestion. */
async function writeFix({ project, issue, version }: IssueContext): Promise<Result<FixSuggestion>> {
  const calls: AiCall[] = [];
  const proposed = await proposeFix({ issue, model: version.model }, (call) => { calls.push(call); });
  if (!proposed.ok) {
    await appendAiCalls(project.id, calls); // spend is saved even when the fix fails
    return proposed;
  }
  const suggestion: FixSuggestion = { issueId: issue.id, ...proposed.data.data, at: new Date().toISOString() };
  const saved = await updateProject(project.id, (current) => ok(storeSuggestion(current, suggestion, [...calls, proposed.data.call])));
  return saved.ok ? ok(suggestion) : saved;
}

/** The fix job: ends with the stored suggestion, or with the plain reason there is none. */
export async function fixJob(context: IssueContext, emit: JobListener): Promise<void> {
  const written = await writeFix(context);
  if (!written.ok) return emit({ type: 'failed', message: written.error, kind: written.kind ?? 'unknown' });
  emit({ type: 'done', data: written.data });
}

/** Checks the issue and a confirmed reading exist, then starts the fix job; gives its job id. */
export async function startFix(projectId: string, issueId: string): Promise<Result<string>> {
  const context = await loadIssueContext(projectId, issueId);
  if (!context.ok) return context;
  // Checked after the last await, so two presses at once can never start two fix jobs.
  if (await runningJob(projectId, 'fix')) return fail(FIX_RUNNING, 'conflict');
  return queueWork('fix', projectId, context.data, fixJob);
}

/** Finds the latest retest when it replayed every current witness of the issue; a person added since, such as by a
 * discovery round, was never retested. */
function retestOfAll(project: Project, issue: Issue): RetestResult | undefined {
  const retest = project.retests.at(-1);
  const replayed = new Set(retest?.transitions.map((t) => t.citizenId));
  return retest && issue.witnessIds.every((id) => replayed.has(id)) ? retest : undefined;
}

/** Checks a blocking or unclear-rule issue: the latest retest replayed every witness and left nobody with its key.
 * Gives the version it was fixed in. */
function checkRetestKey(project: Project, issue: Issue): Result<number> {
  const retest = retestOfAll(project, issue);
  if (!retest || retest.transitions.some((t) => t.issueKeyAfter === issue.key)) return fail(RETEST_BLOCKED, 'conflict');
  return ok(retest.toVersion);
}

/** Checks a judgement issue: the latest retest replayed every witness and left none of them unknown. Gives the version
 * it was fixed in. */
function checkRetestJudgement(project: Project, issue: Issue): Result<number> {
  const retest = retestOfAll(project, issue);
  const witnesses = new Set(issue.witnessIds);
  if (!retest || retest.transitions.some((t) => witnesses.has(t.citizenId) && t.after === 'unknown')) return fail(RETEST_UNCLEAR, 'conflict');
  return ok(retest.toVersion);
}

/** Checks a wording issue: the latest confirmed version no longer reads the clause as unclear. Gives that version. */
function checkWording(project: Project, issue: Issue): Result<number> {
  const version = confirmedVersion(project);
  const reading = version.ok ? version.data.model.readings.find((r) => r.clauseId === issue.clauseId) : undefined;
  if (!version.ok || reading?.status === 'unclear') return fail(REWORD_FIRST, 'conflict');
  return ok(version.data.number);
}

/** Picks an issue's check: a judgement by its witnesses, wording by the reading, any other by the latest retest's keys. */
function checkFixed(project: Project, issue: Issue): Result<number> {
  if (issue.type === 'judgement') return checkRetestJudgement(project, issue);
  return issue.kind === 'wording' ? checkWording(project, issue) : checkRetestKey(project, issue);
}

/** Marks one issue fixed when its check passes, adding history and the officer's approval; a fixed issue stays as it is. */
function applyFixed(project: Project, issueId: string): Result<Project> {
  const issue = project.issues.find((candidate) => candidate.id === issueId);
  if (!issue) return fail(ISSUE_GONE, 'not_found');
  if (issue.status === 'fixed') return ok(project);
  const checked = checkFixed(project, issue);
  if (!checked.ok) return checked;
  issue.status = 'fixed';
  issue.history.push({ version: checked.data, status: 'fixed' });
  project.approvals.push({ at: new Date().toISOString(), what: `Marked ${issue.id} as fixed` });
  return ok(project);
}

/** Marks an issue fixed through the project's queue and gives the issue as saved. */
export async function markIssueFixed(projectId: string, issueId: string): Promise<Result<Issue>> {
  const saved = await updateProject(projectId, (project) => applyFixed(project, issueId));
  return saved.ok ? findIssue(saved.data, issueId) : saved;
}

interface IssueQuestion { projectId: string; issueId: string; question: string }
export async function answerJob(input: IssueQuestion, emit: JobListener) {
  const answered = await askAboutIssue(input.projectId, input.issueId, input.question);
  emit(answered.ok ? { type: 'done', data: answered.data } : { type: 'failed', kind: answered.kind ?? 'unknown', message: answered.error });
}

export async function queueQuestion(input: IssueQuestion) {
  const context = await loadIssueContext(input.projectId, input.issueId);
  return context.ok ? queueWork('answer', input.projectId, input, answerJob) : context;
}
