import { z } from 'zod';
import {
  cleanIntents, fail, ok,
  type AiCall, type AmendmentDraft, type Issue, type IssueStatus, type PolicyVersion, type Project, type Question, type Result, type Run,
  type VersionAmendment,
} from '@civic/core';
import { proposeAmendments } from '../../services/ai/amendmentProposer.js';
import { buildIssueEvidence } from '../../services/ai/issueEvidence.js';
import { type JobEvent, type JobListener } from '../../services/jobService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { queueWork, runningJob } from '../../services/workQueue.js';
import { retestInStages, type RetestStage } from './retestWorkflow.js';
import { APPROVE_JOB, VERSION_JOB, checkEditable, createVersion, readVersionInput, type ClauseEdit, type VersionInput } from './revisionWorkflow.js';

// The two-click remediation loop. Click 1: one AI call proposes a coordinated set of clause amendments for the issues
// the officer picked, stored as a draft on the project (never a version). Click 2: the officer approves the draft,
// possibly with edited wording or some amendments left out, and one job saves it as the next version, checks the
// amended rules, confirms the reading when it raised no questions (no AI call), and retests it on the original test
// citizens and the original synthetic population, reporting each stage as it starts. A reading that raised questions
// stops before the retest so the officer answers them first.

/** The stages the approval job reports, in order, in each progress event's data. */
export type ApprovalStage = 'save' | 'validate' | RetestStage;

interface AmendJobInput { projectId: string; issueIds: string[] }
interface ApproveJobInput { projectId: string; input: VersionInput; amendments: VersionAmendment[]; aiSuggested: boolean }

const AMEND_JOB = 'amend';
const OPEN: readonly IssueStatus[] = ['new', 'open', 'reopened'];
const PICK_ISSUES = 'Choose at least one open issue to fix.';
const TOO_MANY = 'Choose 50 issues or fewer.';
const NO_CONFIRMED = 'Confirm the policy reading first.';
const AWAITING = 'A new version is still waiting for its retest. Retest it first.';
const AMENDING = 'Amendments are already being drafted. Wait for them to finish.';
const APPROVING = 'A version is already being saved and retested. Wait for it to finish.';
const NO_DRAFT = 'There are no proposed amendments to approve. Ask for amendments first.';
const STALE_DRAFT = 'The policy changed since these amendments were proposed. Ask for new amendments.';
const PICK_AMENDMENT = 'Include at least one amendment.';
const NOT_IN_DRAFT = (clauseId: string) => `Clause ${clauseId} is not one of the proposed amendments.`;
const CHANGED = 'The policy changed while the amendments were being drafted. Ask for new amendments.';
const EDIT_A_CLAUSE = 'Change at least one clause.';
const UNCHANGED = (clauseId: string) => `Clause ${clauseId} still has its current wording. Change it, or cancel the edit.`;
const OFFICER_RATIONALE = 'Edited by the officer.';

const AmendBodySchema = z.object({ issueIds: z.array(z.string().min(1)) });
const ApproveBodySchema = z.object({
  edits: z.array(z.object({ clauseId: z.string(), newText: z.string() })),
  note: z.string().optional(),
  officer: z.boolean().optional(),
});
const OfficerFlagSchema = z.object({ officer: z.literal(true) });

/** Finds the version amendments are drafted against: the latest, which must be confirmed with no version waiting. */
function draftBase(project: Project): Result<PolicyVersion> {
  const latest = project.versions.at(-1);
  if (!latest) return fail(NO_CONFIRMED, 'conflict');
  if (!latest.confirmedAt) return fail(latest.number > 1 ? AWAITING : NO_CONFIRMED, 'conflict');
  if (latest.number > 1 && project.retests.at(-1)?.toVersion !== latest.number) return fail(AWAITING, 'conflict');
  return ok(latest);
}

/** Reads the issues to fix: known, still open, once each, at most 50. */
function readIssues(project: Project, body: unknown): Result<Issue[]> {
  const parsed = AmendBodySchema.safeParse(body);
  if (!parsed.success) return fail(PICK_ISSUES, 'invalid_input');
  const ids = [...new Set(parsed.data.issueIds)];
  if (ids.length > 50) return fail(TOO_MANY, 'invalid_input');
  const issues = ids.flatMap((id) => project.issues.filter((issue) => issue.id === id && OPEN.includes(issue.status)));
  if (issues.length === 0 || issues.length !== ids.length) return fail(PICK_ISSUES, 'invalid_input');
  return ok(issues);
}

/** The test runs with journeys, newest first, whose evidence the AI is given; empty before any run. */
function runsWithJourneys(project: Project): Run[] {
  return [...project.runs].reverse().filter((run) => run.journeys.length > 0);
}

/** Stores the draft when the version it was drafted against is still the base; other projects' changes are kept. */
function storeDraft(project: Project, draft: AmendmentDraft, calls: AiCall[]): Result<Project> {
  const base = draftBase(project);
  if (!base.ok || base.data.number !== draft.baseVersion) return fail(CHANGED, 'conflict');
  return ok({ ...project, amendmentDraft: draft, aiLog: [...project.aiLog, ...calls] });
}

/** Asks the AI once for coordinated amendments and stores them as the draft; gives the draft. */
export async function draftAmendments(projectId: string, issueIds: string[], emit: JobListener): Promise<Result<AmendmentDraft>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const base = draftBase(loaded.data);
  if (!base.ok) return base;
  const issues = readIssues(loaded.data, { issueIds });
  if (!issues.ok) return issues;
  const clauses = new Set(issues.data.map((issue) => issue.clauseId)).size;
  emit({ type: 'progress', message: `Drafting amendments for ${issues.data.length} ${issues.data.length === 1 ? 'issue' : 'issues'} across ${clauses} ${clauses === 1 ? 'clause' : 'clauses'}.` });
  const calls: AiCall[] = [];
  const evidence = buildIssueEvidence({
    issues: issues.data, model: base.data.model, baseVersion: base.data.number, runs: runsWithJourneys(loaded.data), suite: loaded.data.suite,
  });
  const input = { issues: issues.data, model: base.data.model, ...(evidence.size > 0 ? { evidence } : {}) };
  const proposed = await proposeAmendments(input, (call) => { calls.push(call); });
  if (!proposed.ok) {
    await appendAiCalls(projectId, calls); // spend is saved even when the proposal fails
    return proposed;
  }
  const draft: AmendmentDraft = {
    baseVersion: base.data.number, issueIds: issues.data.map((issue) => issue.id), ...proposed.data.data, at: new Date().toISOString(),
  };
  const billed = [...calls, proposed.data.call];
  const saved = await updateProject(projectId, (project) => storeDraft(project, draft, billed));
  if (saved.ok) return ok(draft);
  await appendAiCalls(projectId, billed); // a draft that can't be stored is still paid for
  return saved;
}

/** The amendment job: ends with the stored draft, or with the plain reason there is none. */
export async function amendJob({ projectId, issueIds }: AmendJobInput, emit: JobListener): Promise<void> {
  const drafted = await draftAmendments(projectId, issueIds, emit);
  if (!drafted.ok) return emit({ type: 'failed', message: drafted.error, kind: drafted.kind ?? 'unknown' });
  emit({ type: 'done', data: drafted.data });
}

/** Checks the issues and the project, then starts the amendment job; gives its job id. */
export async function startAmendments(projectId: string, body: unknown): Promise<Result<string>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const base = draftBase(loaded.data);
  if (!base.ok) return base;
  const issues = readIssues(loaded.data, body);
  if (!issues.ok) return issues;
  // Checked after the last await, so two presses at once can never start two amendment jobs.
  if (await runningJob(projectId, AMEND_JOB)) return fail(AMENDING, 'conflict');
  const input: AmendJobInput = { projectId, issueIds: issues.data.map((issue) => issue.id) };
  return queueWork(AMEND_JOB, projectId, input, amendJob);
}

/** Checks the approved edits against the draft: at least one, each a drafted clause, once. */
function checkEdits(draft: AmendmentDraft, edits: ClauseEdit[]): Result<ClauseEdit[]> {
  if (edits.length === 0) return fail(PICK_AMENDMENT, 'invalid_input');
  const unknown = edits.find((edit) => !draft.amendments.some((amendment) => amendment.clauseId === edit.clauseId));
  return unknown ? fail(NOT_IN_DRAFT(unknown.clauseId), 'invalid_input') : ok(edits);
}

/** Records what each approved clause change addresses and whether the officer changed the AI's wording. */
function versionAmendments(draft: AmendmentDraft, input: VersionInput): VersionAmendment[] {
  return input.edits.flatMap((edit) => {
    const amendment = draft.amendments.find((candidate) => candidate.clauseId === edit.clauseId);
    if (!amendment) return [];
    const edited = edit.newText !== amendment.newText.trim();
    return [{ clauseId: edit.clauseId, addressesIssueIds: amendment.addressesIssueIds, rationale: amendment.rationale, edited }];
  });
}

/** Reads an approval: the included amendments' wording, checked as any new version's edits, with the draft's intents. */
function readApproval(project: Project, body: unknown): Result<ApproveJobInput> {
  const draft = project.amendmentDraft;
  if (!draft) return fail(NO_DRAFT, 'conflict');
  const base = draftBase(project);
  if (!base.ok) return base;
  if (base.data.number !== draft.baseVersion) return fail(STALE_DRAFT, 'conflict');
  const parsed = ApproveBodySchema.safeParse(body);
  if (!parsed.success) return fail(PICK_AMENDMENT, 'invalid_input');
  const edits = checkEdits(draft, parsed.data.edits);
  if (!edits.ok) return edits;
  const input = readVersionInput({ edits: edits.data, intents: draft.intents, ...(parsed.data.note ? { note: parsed.data.note } : {}) });
  if (!input.ok) return input;
  const editable = checkEditable(project, input.data.edits);
  if (!editable.ok) return editable;
  const amendments = versionAmendments(draft, input.data);
  return ok({ projectId: project.id, input: input.data, amendments, aiSuggested: amendments.every((amendment) => !amendment.edited) });
}

/** Refuses an edit that keeps its clause's current wording, so the officer's version always changes something. */
function checkChanged(base: PolicyVersion, edits: ClauseEdit[]): Result<ClauseEdit[]> {
  const same = edits.find((edit) => base.model.clauses.some((clause) => clause.id === edit.clauseId && clause.text.trim() === edit.newText));
  return same ? fail(UNCHANGED(same.clauseId), 'invalid_input') : ok(edits);
}

/** Records each officer edit as the officer's own, still aimed at the open issues the base version's change to that
 * clause addressed. The AI's reason for that earlier change is not carried: it explains words the officer has replaced. */
function officerAmendments(project: Project, base: PolicyVersion, edits: ClauseEdit[]): VersionAmendment[] {
  const open = new Set(project.issues.filter((issue) => issue.status !== 'fixed').map((issue) => issue.id));
  return edits.map((edit) => {
    const carried = base.amendments?.find((amendment) => amendment.clauseId === edit.clauseId);
    const addressesIssueIds = (carried?.addressesIssueIds ?? []).filter((id) => open.has(id));
    return { clauseId: edit.clauseId, addressesIssueIds, rationale: OFFICER_RATIONALE, edited: true };
  });
}

/** Reads the officer's own wording, with no draft: checked as any new version's edits, with the base version's intents. */
function readOfficerApproval(project: Project, body: unknown): Result<ApproveJobInput> {
  const base = draftBase(project);
  if (!base.ok) return base;
  const parsed = ApproveBodySchema.safeParse(body);
  if (!parsed.success || parsed.data.edits.length === 0) return fail(EDIT_A_CLAUSE, 'invalid_input');
  // The officer refines the base version's change, so its intents still say what the change does.
  const intents = cleanIntents(base.data.intent ?? []);
  const input = readVersionInput({ edits: parsed.data.edits, intents, ...(parsed.data.note ? { note: parsed.data.note } : {}) });
  if (!input.ok) return input;
  const editable = checkEditable(project, input.data.edits);
  if (!editable.ok) return editable;
  const changed = checkChanged(base.data, input.data.edits);
  if (!changed.ok) return changed;
  return ok({ projectId: project.id, input: input.data, amendments: officerAmendments(project, base.data, input.data.edits), aiSuggested: false });
}

/** Reads an approval of the officer's own wording when the body says so, otherwise of the stored draft. */
function readAnyApproval(project: Project, body: unknown): Result<ApproveJobInput> {
  return OfficerFlagSchema.safeParse(body).success ? readOfficerApproval(project, body) : readApproval(project, body);
}

/** Builds a progress event naming the stage that starts. */
function stageEvent(stage: ApprovalStage, message: string): JobEvent {
  return { type: 'progress', message, data: { stage } };
}

const RETEST_MESSAGES: Record<RetestStage, string> = {
  replay: 'Replaying the original test citizens and synthetic population.',
  issues: 'Checking the issues found before.',
  regressions: 'Looking for new barriers and regressions.',
  impact: 'Calculating the before-and-after impact.',
};

/** The sign-off line for a question the approval settled with the AI's own reading. */
function readAsLine(question: Question): string {
  return `Read as (clause ${question.clauseId}): ${question.proposedReading ?? question.text}`;
}

/** Confirms a new version as the AI read it, without stopping to ask: each open question takes the AI's proposed
 * reading (a Confirm answer) and is recorded as a "Read as" line in the sign-off. No AI call is needed, as Confirm
 * rewrites nothing. */
function confirmAsRead(project: Project, number: number): Result<Project> {
  const version = project.versions.at(-1);
  if (version?.number !== number || version.confirmedAt) return fail('This version changed while it was being checked.', 'conflict');
  const at = new Date().toISOString();
  for (const question of version.model.questions.filter((open) => !open.answer)) {
    question.answer = { kind: 'confirm' };
    project.approvals.push({ at, what: readAsLine(question) });
  }
  version.confirmedAt = at;
  project.approvals.push({ at, what: `Confirmed the reading of version ${number}` });
  return ok(project);
}

/** The approval job: save the version, check its rules, confirm it, retest it; each stage is reported as it starts. */
export async function approveJob({ projectId, input, amendments, aiSuggested }: ApproveJobInput, emit: JobListener): Promise<void> {
  const failed = (result: { error: string; kind?: string }) => emit({ type: 'failed', message: result.error, kind: result.kind ?? 'unknown' });
  emit(stageEvent('save', 'Saving the revised policy version.'));
  // createVersion's own progress line (reading the amended clauses) belongs to the save stage.
  const forward: JobListener = (event) => emit(event.type === 'progress' ? stageEvent('save', event.message) : event);
  const made = await createVersion(projectId, input, forward, { amendments, aiSuggested, clearDraft: true });
  if (!made.ok) return failed(made);
  const number = made.data.number;
  emit(stageEvent('validate', `Checking the amended rules of version ${number}.`));
  const confirmed = await updateProject(projectId, (project) => confirmAsRead(project, number));
  if (!confirmed.ok) return failed(confirmed);
  const retested = await retestInStages(projectId, number, async (stage) => {
    emit(stageEvent(stage, RETEST_MESSAGES[stage]));
    await new Promise((resolve) => setImmediate(resolve));
  });
  if (!retested.ok) return failed(retested);
  emit({ type: 'done', data: { version: number, needsAnswers: false } });
}

/** Checks the approval (the draft's or the officer's own wording) against the project, then starts the approval job;
 * gives its job id. */
export async function startApproval(projectId: string, body: unknown): Promise<Result<string>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const approval = readAnyApproval(loaded.data, body);
  if (!approval.ok) return approval;
  // Checked after the last await, so two presses at once can never make two versions.
  if (await runningJob(projectId, APPROVE_JOB) || await runningJob(projectId, VERSION_JOB)) return fail(APPROVING, 'conflict');
  return queueWork(APPROVE_JOB, projectId, approval.data, approveJob);
}
