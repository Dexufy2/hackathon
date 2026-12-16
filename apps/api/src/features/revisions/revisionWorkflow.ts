import { queueWork, runningJob } from '../../services/workQueue.js';
import { z } from 'zod';
import {
  fail, ok,
  type AiCall, type ChangeIntent, type Clause, type ClauseId, type PolicyModel, type PolicyVersion, type Project,
  type ReadingChunk, type Result, type VersionAmendment,
} from '@civic/core';
import { rereadClauses } from '../../services/ai/policyReader.js';
import { type JobListener } from '../../services/jobService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { assembleModel, byClauseOrder, cleanChunk, linkRules, uniqueRuleIds } from '../../utils/readingCleaner.js';

// New versions: the officer rewrites clauses, the AI rereads only those, and the result is appended as an unconfirmed
// version. Its questions are answered and confirmed through the policy feature's own /questions and /confirm, which act
// on the latest version. The AI's reading is checked by code like the first reading, and the AI never decides an outcome.

export interface ClauseEdit { clauseId: ClauseId; newText: string }
export interface VersionInput { edits: ClauseEdit[]; intents: ChangeIntent[]; note?: string; suggestionIssueId?: string }
/** What a version made from an approved amendment draft records, and whether the draft is used up. */
export interface VersionOrigin { amendments?: VersionAmendment[]; aiSuggested?: boolean; clearDraft?: boolean }

export const VERSION_JOB = 'version';
/** The approval job also makes a version, so neither may start while the other runs. */
export const APPROVE_JOB = 'approve';
const INTENTS = ['add_route', 'change_eligibility', 'clarify_wording'] as const satisfies readonly ChangeIntent[];
// 50, as an amendment draft covers at most 50 issues, one amendment per clause, and approving it makes one version.
// With at most 4,000 characters each, a version's edited wording is capped at 200,000 characters.
const MAX_EDITS = 50;
const MAX_WORDING = 4000;
const MAX_NOTE = 500;
const NOT_CONFIRMED = 'Confirm the policy reading first.';
const STILL_READING = 'A new version is already being read. Wait for it to finish.';
const CHANGED = 'The policy changed while your edit was being read. Check it, then try again.';
const CHANGE_A_CLAUSE = 'Change at least one clause.';
const EDIT_SHAPE = 'Give each change a clause number and its new wording.';
const CHANGE_ONCE = 'Change each clause only once.';
const TOO_MANY_EDITS = 'Change at most 50 clauses in one version.';
const PICK_INTENT = 'Choose what the change does: add a way to claim, change who is covered, or clarify the wording.';
const NOTE_TEXT = 'Write the note as plain text.';
const NOTE_TOO_LONG = 'Keep the note to 500 characters or fewer.';
const SHAPE_MESSAGES: Record<string, string> = { edits: EDIT_SHAPE, intents: PICK_INTENT, note: NOTE_TEXT, suggestionIssueId: EDIT_SHAPE };

const VersionBodySchema = z.object({
  edits: z.array(z.object({ clauseId: z.string(), newText: z.string() })),
  intents: z.array(z.enum(INTENTS)),
  note: z.string().optional(),
  suggestionIssueId: z.string().optional(),
});

/** Picks the plain message for a request body of the wrong shape, by the first field that is wrong. */
function shapeMessage(error: z.ZodError): string {
  return SHAPE_MESSAGES[String(error.issues[0]?.path[0] ?? '')] ?? CHANGE_A_CLAUSE;
}

/** Finds what is wrong with one edit's wording: empty once trimmed, or longer than 4,000 characters. */
function wordingProblem(edit: ClauseEdit): string | undefined {
  if (edit.newText === '') return `Write the new wording for clause ${edit.clauseId}.`;
  return edit.newText.length > MAX_WORDING ? `Keep the new wording for clause ${edit.clauseId} to 4,000 characters or fewer.` : undefined;
}

/** Finds the first problem with a well-shaped request: no edits or over 50, a clause twice, bad wording, no intent, or a long note. */
function findProblem(input: VersionInput): string | undefined {
  const ids = input.edits.map((edit) => edit.clauseId);
  if (ids.length === 0) return CHANGE_A_CLAUSE;
  if (ids.length > MAX_EDITS) return TOO_MANY_EDITS;
  if (new Set(ids).size !== ids.length) return CHANGE_ONCE;
  const wording = input.edits.map(wordingProblem).find((problem) => problem !== undefined);
  if (wording) return wording;
  if (input.intents.length === 0) return PICK_INTENT;
  return (input.note?.length ?? 0) > MAX_NOTE ? NOTE_TOO_LONG : undefined;
}

/** Reads a new version's request body: edits with trimmed wording, intents, an optional note and suggestion issue. */
export function readVersionInput(body: unknown): Result<VersionInput> {
  const parsed = VersionBodySchema.safeParse(body);
  if (!parsed.success) return fail(shapeMessage(parsed.error), 'invalid_input');
  const { edits, intents, suggestionIssueId } = parsed.data;
  const note = parsed.data.note?.trim();
  const input: VersionInput = {
    edits: edits.map((edit) => ({ clauseId: edit.clauseId, newText: edit.newText.trim() })), intents: [...new Set(intents)],
    ...(note ? { note } : {}), ...(suggestionIssueId ? { suggestionIssueId } : {}),
  };
  const problem = findProblem(input);
  return problem ? fail(problem, 'invalid_input') : ok(input);
}

/** Finds the version an edit starts from: the latest, which must be confirmed and hold every edited clause. */
export function checkEditable(project: Project, edits: ClauseEdit[]): Result<PolicyVersion> {
  const latest = project.versions.at(-1);
  if (!latest?.confirmedAt) return fail(NOT_CONFIRMED, 'conflict');
  const missing = edits.find((edit) => !latest.model.clauses.some((clause) => clause.id === edit.clauseId));
  return missing ? fail(`This policy has no clause ${missing.clauseId}.`, 'invalid_input') : ok(latest);
}

/** Copies the model with the edited clauses' new wording; every other clause keeps its own. */
function withNewWording(model: PolicyModel, edits: ClauseEdit[]): PolicyModel {
  const wording = new Map(edits.map((edit) => [edit.clauseId, edit.newText]));
  return { ...model, clauses: model.clauses.map((clause) => ({ ...clause, text: wording.get(clause.id) ?? clause.text })) };
}

/** Swaps in the reread of the edited clauses; every other clause keeps its reading, rules and rule ids. */
function mergeReread(model: PolicyModel, edited: Clause[], raw: ReadingChunk): PolicyModel {
  // The answered questions of unedited clauses stay with the version that asked them: Confirm would resend them to the AI.
  const cleaned = cleanChunk(edited, raw);
  // cleanChunk runs checkReading on the edited clauses; assembleModel adds placeholders and questions for skipped or
  // unclear ones, as in the first reading.
  const fresh = assembleModel(edited, [{ ...cleaned, rules: cleaned.rules.map((rule) => ({ ...rule, source: 'document' as const })) }]);
  const editedIds = new Set(edited.map((clause) => clause.id));
  const kept = model.rules.filter((rule) => !editedIds.has(rule.clauseId));
  const rules = byClauseOrder(model.clauses, uniqueRuleIds([...kept, ...fresh.rules]));
  const reread = new Map(linkRules(fresh.readings, rules).map((reading) => [reading.clauseId, reading]));
  const readings = model.readings.map((reading) => reread.get(reading.clauseId) ?? reading);
  return { ...model, rules, readings, questions: fresh.questions };
}

/** Rereads the edited clauses through the AI and merges them into a copy of the model; every AI call goes to calls. */
async function rereadModel(model: PolicyModel, edits: ClauseEdit[], calls: AiCall[]): Promise<Result<PolicyModel>> {
  const rewritten = withNewWording(model, edits);
  const edited = rewritten.clauses.filter((clause) => edits.some((edit) => edit.clauseId === clause.id));
  const read = await rereadClauses(rewritten, edited, (call) => { calls.push(call); });
  if (!read.ok) return read;
  calls.push(read.data.call);
  return ok(mergeReread(rewritten, edited, read.data.data));
}

/** Tells whether every edit is the AI's stored fix word for word, so the version is marked "Suggested by AI". */
function usesSuggestion(project: Project, input: VersionInput): boolean {
  if (!input.suggestionIssueId) return false;
  const suggestion = project.fixSuggestions?.find((candidate) => candidate.issueId === input.suggestionIssueId);
  // One typed edit means the officer wrote part of the version, so it is never labelled as the AI's. Edits are trimmed
  // when read, so the suggestion is compared trimmed too.
  return input.edits.every((edit) => edit.clauseId === suggestion?.clauseId && edit.newText === suggestion.newText.trim());
}

/** Builds the new unconfirmed version: its model, what changed and why, and the AI label only when the AI's words were used. */
function buildVersion(project: Project, input: VersionInput, read: Pick<PolicyVersion, 'number' | 'model'>, origin: VersionOrigin = {}): PolicyVersion {
  const version: PolicyVersion = { ...read, intent: input.intents, editedClauseIds: input.edits.map((edit) => edit.clauseId) };
  if (input.note) version.intentNote = input.note;
  if (origin.aiSuggested || usesSuggestion(project, input)) version.aiSuggested = true;
  if (origin.amendments && origin.amendments.length > 0) version.amendments = origin.amendments;
  return version;
}

/** Appends the new version to the project as it is now, unless its latest version is no longer the confirmed base. */
function appendVersion(project: Project, base: number, version: PolicyVersion, clearDraft = false): Result<Project> {
  const latest = project.versions.at(-1);
  if (latest?.number !== base || !latest.confirmedAt) return fail(CHANGED, 'conflict');
  const appended = { ...project, versions: [...project.versions, version] };
  if (clearDraft) delete appended.amendmentDraft;
  return ok(appended);
}

/** Makes a new unconfirmed version from the latest confirmed one by rereading only the edited clauses. */
export async function createVersion(projectId: string, input: VersionInput, emit: JobListener, origin: VersionOrigin = {}): Promise<Result<PolicyVersion>> {
  // A failed reread saves only its AI calls.
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const base = checkEditable(loaded.data, input.edits);
  if (!base.ok) return base;
  const count = input.edits.length;
  emit({ type: 'progress', message: `Reading ${count} changed ${count === 1 ? 'clause' : 'clauses'}.` });
  const calls: AiCall[] = [];
  const model = await rereadModel(base.data.model, input.edits, calls);
  const logged = await appendAiCalls(projectId, calls); // spend is saved even when the reread fails
  if (!model.ok) return model;
  if (!logged.ok) return logged;
  const version = buildVersion(loaded.data, input, { number: base.data.number + 1, model: model.data }, origin);
  const saved = await updateProject(projectId, (project) => appendVersion(project, base.data.number, version, origin.clearDraft));
  return saved.ok ? ok(version) : saved;
}

/** The version job: ends with the new version's number, or with the plain reason none was made. */
export async function versionJob({ projectId, input }: { projectId: string; input: VersionInput }, emit: JobListener): Promise<void> {
  const made = await createVersion(projectId, input, emit);
  if (!made.ok) return emit({ type: 'failed', message: made.error, kind: made.kind ?? 'unknown' });
  emit({ type: 'done', data: { version: made.data.number } });
}

/** Checks the request and the project, then starts the job that reads the edit into a new version; returns its job id. */
export async function startVersion(projectId: string, body: unknown): Promise<Result<string>> {
  const input = readVersionInput(body);
  if (!input.ok) return input;
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const editable = checkEditable(loaded.data, input.data.edits);
  if (!editable.ok) return editable;
  // Checked after the last await, so two presses at once can never start two version jobs.
  if (await runningJob(projectId, VERSION_JOB) || await runningJob(projectId, APPROVE_JOB)) return fail(STILL_READING, 'conflict');
  return queueWork(VERSION_JOB, projectId, { projectId, input: input.data }, versionJob);
}
