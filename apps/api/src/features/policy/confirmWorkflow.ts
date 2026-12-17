import {
  fail, ok,
  type AiCall, type Clause, type ClauseId, type ClauseReading, type PolicyModel, type PolicyRule, type PolicyVersion,
  type Project, type Question, type ReadingChunk, type Result,
} from '@civic/core';
import { applyAnswers, type AnswerUpdate } from '../../services/ai/policyReader.js';
import { type JobListener } from '../../services/jobService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { queueWork, runningJob } from '../../services/workQueue.js';
import { byClauseOrder, cleanChunk, isUnread, linkRules, uniqueRuleIds } from '../../utils/readingCleaner.js';
import { ALREADY_CONFIRMED } from './readingWorkflow.js';

// Answers and confirm: save the officer's answers to the reader's questions, then confirm the reading.
// Confirm's AI call runs outside the project queue; its result is applied inside updateProject after re-checking.
// On AWS, a Confirm that needs the AI runs as a background job (startConfirm), so it never outlasts the API's timeout.

export type Answer = NonNullable<Question['answer']>;
/** How a Confirm on AWS went: confirmed at once, or started as the job that confirms it. */
export type ConfirmStart = { mode: 'sync'; version: PolicyVersion } | { mode: 'async'; jobId: string };
interface Confirmation { number: number; readModel: string; model: PolicyModel }

export const CONFIRM_JOB = 'confirm';
const STILL_CONFIRMING = 'This reading is already being confirmed. Wait for it to finish.';

const NO_POLICY = 'Upload a policy PDF first.';
const QUESTION_GONE = 'This question no longer exists.';
const ANSWER_ALL = 'Answer every question first.';
const CHANGED = 'This reading changed while you were confirming. Check it, then press Confirm again.';
// Confirm sends every clarify answer to the AI in one call; each is at most 1,000 characters, so this allows 20 in full.
const MAX_TOTAL_CLARIFY_CHARS = 20_000;
const CLARIFY_TOO_LONG = 'Keep the combined length of your clarifications under 20,000 characters.';

/** Finds a project's latest version, which must exist and still be open for answers. */
function openVersion(project: Project): Result<PolicyVersion> {
  const version = project.versions.at(-1);
  if (!version) return fail(NO_POLICY, 'conflict');
  return version.confirmedAt ? fail(ALREADY_CONFIRMED, 'conflict') : ok(version);
}

/** Records an answer on one question of the project's open version. */
function recordAnswer(project: Project, questionId: string, answer: Answer): Result<Project> {
  const open = openVersion(project);
  if (!open.ok) return open;
  const question = open.data.model.questions.find((q) => q.id === questionId);
  if (!question) return fail(QUESTION_GONE, 'not_found');
  question.answer = answer;
  return ok(project);
}

/** Saves the officer's answer to one question of the latest version. */
export async function answerQuestion(projectId: string, questionId: string, answer: Answer): Promise<Result<Question>> {
  const saved = await updateProject(projectId, (project) => recordAnswer(project, questionId, answer));
  if (!saved.ok) return saved;
  const question = saved.data.versions.at(-1)?.model.questions.find((q) => q.id === questionId);
  return question ? ok(question) : fail(QUESTION_GONE, 'not_found');
}

/** Checks that a version's clarify answers, which Confirm sends to the AI together, total at most 20,000 characters. */
export function checkClarifyLength(version: PolicyVersion): Result<PolicyVersion> {
  let total = 0;
  for (const question of version.model.questions) {
    if (question.answer?.kind === 'clarify') total += question.answer.text?.length ?? 0;
  }
  return total > MAX_TOTAL_CLARIFY_CHARS ? fail(CLARIFY_TOO_LONG, 'invalid_input') : ok(version);
}

/** Finds the version Confirm acts on: the open latest version, with every question answered and clarifications in length. */
function readyToConfirm(project: Project): Result<PolicyVersion> {
  const open = openVersion(project);
  if (!open.ok) return open;
  if (open.data.model.questions.some((question) => !question.answer)) return fail(ANSWER_ALL, 'conflict');
  return checkClarifyLength(open.data);
}

/** Lists the clauses a clarify answer is about. */
function clarifiedClauses(answered: Question[]): Set<ClauseId> {
  return new Set(answered.filter((question) => question.answer?.kind === 'clarify').map((question) => question.clauseId));
}

/** The clauses a rewrite may change: every clarified clause, and each not_sure clause that is not an unread placeholder. */
function rewritable(model: PolicyModel, answered: Question[], clarified: Set<ClauseId>): Clause[] {
  const unread = new Set(model.readings.filter(isUnread).map((reading) => reading.clauseId));
  const ids = new Set(answered.map((question) => question.clauseId).filter((id) => clarified.has(id) || !unread.has(id)));
  return model.clauses.filter((clause) => ids.has(clause.id));
}

/** Tells whether a clarified clause came back clear: a reading that isn't unclear, with a rule when it says it sets one. */
function isClear(clauseId: ClauseId, checked: ReadingChunk): boolean {
  const reading = checked.readings.find((r) => r.clauseId === clauseId);
  const hasRule = checked.rules.some((rule) => rule.clauseId === clauseId);
  return reading !== undefined && reading.status !== 'unclear' && (reading.status !== 'rule' || hasRule);
}

/** Copies onto an existing rule a field its same-id, same-kind AI twin set to 'unknown', and nothing else. */
function markUnknown(rule: PolicyRule, twin: PolicyRule | undefined): PolicyRule {
  if (rule.kind === 'deadline' && twin?.kind === 'deadline' && twin.lateOutcome === 'unknown') return { ...rule, lateOutcome: 'unknown' };
  if (rule.kind === 'list_required' && twin?.kind === 'list_required' && twin.appealAvailable === 'unknown') return { ...rule, appealAvailable: 'unknown' };
  if (rule.kind === 'step' && twin?.kind === 'step' && twin.proxyAllowed === 'unknown') return { ...rule, proxyAllowed: 'unknown' };
  return rule;
}

/** Keeps a not_sure clause's reading; the AI may only reword its summary and mark it unclear. */
function keepReading(before: ClauseReading, after: ClauseReading | undefined): ClauseReading {
  if (!after) return before;
  return { ...before, plainSummary: after.plainSummary, status: after.status === 'unclear' ? 'unclear' : before.status };
}

/** Rebuilds a not_sure clause from the model, so the AI can only set fields to 'unknown', never change who is covered. */
function guardUnsure(model: PolicyModel, clauseId: ClauseId, update: AnswerUpdate): AnswerUpdate {
  const proposed = update.rules.filter((rule) => rule.clauseId === clauseId);
  const rules = model.rules
    .filter((rule) => rule.clauseId === clauseId)
    .map((rule) => markUnknown(rule, proposed.find((p) => p.id === rule.id && p.kind === rule.kind)));
  const before = model.readings.find((reading) => reading.clauseId === clauseId);
  const after = update.readings.find((reading) => reading.clauseId === clauseId);
  return { rules, readings: before ? [keepReading(before, after)] : [] };
}

/** Checks the AI's rewrite: a clarified clause must come back clear or the confirm stops with 422; a not_sure clause is rebuilt.
 * A clarified clause whose only doubt is a step that neither its words nor the answers give a way to do ends unclear,
 * like a not_sure clause: the step is dropped rather than given an invented route, and the clause is reported later. */
function checkUpdate(model: PolicyModel, update: AnswerUpdate, answered: Question[]): Result<AnswerUpdate> {
  const clarified = clarifiedClauses(answered);
  const clauses = rewritable(model, answered, clarified);
  const strict = clauses.filter((clause) => clarified.has(clause.id));
  const checked = cleanChunk(strict, { ...update, questions: [] }, answered);
  const unclear = strict.find((clause) => !isClear(clause.id, checked) && !checked.unrouted.includes(clause.id));
  if (unclear) return fail(`We couldn't apply your answer for clause ${unclear.id}. Please reword it and try again.`, 'unapplied');
  // A not_sure clause may end unclear: its question is answered, and an unclear reading is reported later.
  const unsure = clauses.filter((clause) => !clarified.has(clause.id)).map((clause) => guardUnsure(model, clause.id, update));
  return ok({ rules: [...checked.rules, ...unsure.flatMap((u) => u.rules)], readings: [...checked.readings, ...unsure.flatMap((u) => u.readings)] });
}

/** Swaps in the rules and reading of each clause the rewrite gave a reading for; every other clause stays as it was. */
function mergeAnswers(model: PolicyModel, update: AnswerUpdate): PolicyModel {
  const rewritten = new Map(update.readings.map((reading) => [reading.clauseId, reading]));
  const kept = model.rules.filter((rule) => !rewritten.has(rule.clauseId));
  const added = update.rules.filter((rule) => rewritten.has(rule.clauseId));
  const rules = byClauseOrder(model.clauses, uniqueRuleIds([...kept, ...added]));
  const readings = model.readings.map((reading) => rewritten.get(reading.clauseId) ?? reading);
  return { ...model, rules, readings: linkRules(readings, rules) };
}

/** Lists the questions whose answers Confirm sends to the AI: those answered clarify or not_sure. */
function rewriteQuestions(model: PolicyModel): Question[] {
  return model.questions.filter((q) => q.answer?.kind === 'clarify' || q.answer?.kind === 'not_sure');
}

/** Rewrites the clauses answered clarify or not_sure through the AI, adding every AI call to calls; else no AI call. */
async function rewriteModel(model: PolicyModel, calls: AiCall[]): Promise<Result<PolicyModel>> {
  const answered = rewriteQuestions(model);
  if (answered.length === 0) return ok(model);
  const applied = await applyAnswers(model, answered, (call) => { calls.push(call); });
  if (!applied.ok) return applied;
  calls.push(applied.data.call);
  const checked = checkUpdate(model, applied.data.data, answered);
  return checked.ok ? ok(mergeAnswers(model, checked.data)) : checked;
}

/** Confirms the open version as it is now, unless it changed since the rewrite read it; records the approval. */
function confirmVersion(project: Project, confirmation: Confirmation): Result<Project> {
  const ready = readyToConfirm(project);
  if (!ready.ok) return ready;
  const version = ready.data;
  // A re-upload or a changed answer while the AI worked would make the rewrite stale.
  if (version.number !== confirmation.number || JSON.stringify(version.model) !== confirmation.readModel) return fail(CHANGED, 'conflict');
  version.model = confirmation.model;
  version.confirmedAt = new Date().toISOString();
  project.approvals.push({ at: version.confirmedAt, what: `Confirmed the reading of version ${version.number}` });
  return ok(project);
}

/** Confirms the latest version once every question has an answer, applying clarify and not_sure answers first. */
export async function confirmReading(projectId: string): Promise<Result<PolicyVersion>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const ready = readyToConfirm(loaded.data);
  if (!ready.ok) return ready;
  const readModel = JSON.stringify(ready.data.model);
  const calls: AiCall[] = [];
  const rewritten = await rewriteModel(ready.data.model, calls);
  const logged = await appendAiCalls(projectId, calls); // spend is saved even when the rewrite fails
  if (!rewritten.ok) return rewritten;
  if (!logged.ok) return logged;
  const confirmation = { number: ready.data.number, readModel, model: rewritten.data };
  const saved = await updateProject(projectId, (project) => confirmVersion(project, confirmation));
  if (!saved.ok) return saved;
  const version = saved.data.versions.at(-1);
  return version ? ok(version) : fail(NO_POLICY, 'conflict');
}

/** The confirm job: ends with the confirmed version, or with the plain reason and kind it was not confirmed. */
export async function confirmJob({ projectId }: { projectId: string }, emit: JobListener): Promise<void> {
  emit({ type: 'progress', message: 'Applying your answers and confirming the reading.' });
  const confirmed = await confirmReading(projectId);
  emit(confirmed.ok ? { type: 'done', data: confirmed.data } : { type: 'failed', kind: confirmed.kind ?? 'unknown', message: confirmed.error });
}

/** Confirms on AWS: at once when no answer needs the AI, else checks the answers now and queues the confirm job. */
export async function startConfirm(projectId: string): Promise<Result<ConfirmStart>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const ready = readyToConfirm(loaded.data);
  if (!ready.ok) return ready;
  if (await runningJob(projectId, CONFIRM_JOB)) return fail(STILL_CONFIRMING, 'conflict');
  if (rewriteQuestions(ready.data.model).length === 0) {
    const confirmed = await confirmReading(projectId);
    return confirmed.ok ? ok({ mode: 'sync', version: confirmed.data }) : confirmed;
  }
  const queued = await queueWork(CONFIRM_JOB, projectId, { projectId }, confirmJob);
  return queued.ok ? ok({ mode: 'async', jobId: queued.data }) : queued;
}
