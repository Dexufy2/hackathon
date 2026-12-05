import {
  fail, ok,
  type AiCall, type Clause, type ClauseId, type PolicyModel, type PolicyVersion, type Project, type Question,
  type ReadingChunk, type Result,
} from '@civic/core';
import { applyAnswers, type AnswerUpdate } from '../../services/ai/policyReader.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { byClauseOrder, cleanChunk, isUnread, linkRules, uniqueRuleIds } from './readingCleaner.js';
import { ALREADY_CONFIRMED } from './readingWorkflow.js';

// Answers and confirm: save the officer's answers to the reader's questions, then confirm the reading.
// Confirm's AI call runs outside the project queue; its result is applied inside updateProject after re-checking.

export type Answer = NonNullable<Question['answer']>;
interface Confirmation { number: number; readModel: string; model: PolicyModel }

const NO_POLICY = 'Upload a policy PDF first.';
const QUESTION_GONE = 'This question no longer exists.';
const ANSWER_ALL = 'Answer every question first.';
const CHANGED = 'This reading changed while you were confirming. Check it, then press Confirm again.';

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

/** Finds the version Confirm acts on: the open latest version, with every question answered. */
function readyToConfirm(project: Project): Result<PolicyVersion> {
  const open = openVersion(project);
  if (!open.ok) return open;
  return open.data.model.questions.some((question) => !question.answer) ? fail(ANSWER_ALL, 'conflict') : open;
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

/** Checks the AI's rewrite like a reading; a clarified clause that doesn't come back clear stops the confirm with 422. */
function checkUpdate(model: PolicyModel, update: AnswerUpdate, answered: Question[]): Result<AnswerUpdate> {
  // A not_sure clause may come back unclear: its question is answered, and an unclear reading is reported later.
  const clarified = clarifiedClauses(answered);
  const clauses = rewritable(model, answered, clarified);
  const checked = cleanChunk(clauses, { ...update, questions: [] });
  const unclear = clauses.find((clause) => clarified.has(clause.id) && !isClear(clause.id, checked));
  if (unclear) return fail(`We couldn't apply your answer for clause ${unclear.id}. Please reword it and try again.`, 'unapplied');
  return ok({ rules: checked.rules, readings: checked.readings });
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

/** Rewrites the clauses answered clarify or not_sure through the AI, adding every AI call to calls; else no AI call. */
async function rewriteModel(model: PolicyModel, calls: AiCall[]): Promise<Result<PolicyModel>> {
  const answered = model.questions.filter((q) => q.answer?.kind === 'clarify' || q.answer?.kind === 'not_sure');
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
