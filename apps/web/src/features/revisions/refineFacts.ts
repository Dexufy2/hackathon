import type { ClauseId, Issue, PolicyVersion, Project } from '@civic/core';
import type { ClauseSource } from '@components/CitizenCard/CitizenCard';
import type { VersionInput } from '@domain/revisions';
import { latestConfirmed, needsRetest } from './retestFacts';
import type { RefineDraft } from './useRefineDraft';

// What the Refine screen reads from the project: which issue to work on, the version a change would start from, a
// version already made but not yet retested, how to quote a clause, and what a job's AI calls cost.

/** Picks the issue to refine. A version still being read keeps the issue it was made for (readingFor). A version
 * waiting for its questions or its retest keeps its clause: the issue in the address when it is on that clause, else
 * the first open issue on it, else any issue on it. Otherwise the issue in the address, else the first one still open.
 * So the reload after Create, which turns the reading into a waiting version, never swaps the issue on screen. */
export function issueToRefine(project: Project, asked: string | null, readingFor?: string): Issue | undefined {
  const byId = (id: string | null | undefined) => (id ? project.issues.find((issue) => issue.id === id) : undefined);
  const reading = byId(readingFor);
  if (reading) return reading;
  const waiting = versionAwaitingRetest(project)?.version.editedClauseIds;
  const onClause = waiting ? project.issues.filter((issue) => waiting.includes(issue.clauseId)) : [];
  const askedIssue = byId(asked);
  if (onClause.length > 0) return (askedIssue && onClause.includes(askedIssue) ? askedIssue : undefined) ?? onClause.find(isOpen) ?? onClause[0];
  return asked ? askedIssue : project.issues.find(isOpen);
}

/** Says whether an issue still needs a fix. */
function isOpen(issue: Issue): boolean {
  return issue.status !== 'fixed';
}

/** A version the officer made that still needs its questions, its confirmation or its retest, with the one before it. */
export interface MadeVersion { version: PolicyVersion; base?: PolicyVersion }

/** Finds a version made in Refine that hasn't been retested: one still unconfirmed, or confirmed with no retest yet. */
export function versionAwaitingRetest(project: Project): MadeVersion | undefined {
  const confirmed = latestConfirmed(project);
  const newest = project.versions.at(-1);
  const unconfirmed = newest && !newest.confirmedAt && newest.number > (confirmed?.number ?? 0) ? newest : undefined;
  const made = unconfirmed ?? (needsRetest(project) ? confirmed : undefined);
  if (!made) return undefined;
  return { version: made, base: project.versions.find((version) => version.number === made.number - 1) };
}

/** Builds the lookup the CitizenCard uses to quote a clause from a version. */
export function clauseLookup(version: PolicyVersion | undefined): (clauseId: ClauseId) => ClauseSource | undefined {
  return (clauseId) => {
    const clause = version?.model.clauses.find((candidate) => candidate.id === clauseId);
    return clause ? { text: clause.text, page: clause.page } : undefined;
  };
}

/** Adds up what the AI calls logged since a job started cost, from the ids logged before it. */
export function newCallsCost(project: Project, knownIds: string[]): number {
  const known = new Set(knownIds);
  return project.aiLog.filter((call) => !known.has(call.id)).reduce((sum, call) => sum + call.costUsd, 0);
}

/** Says whether confirming this version asks the AI: it is unconfirmed and a question was answered Clarify or Not sure. */
export function appliesAnswersWithAi(version: PolicyVersion): boolean {
  if (version.confirmedAt) return false;
  return version.model.questions.some((question) => question.answer?.kind === 'clarify' || question.answer?.kind === 'not_sure');
}

/** Builds the API's request for a new version from the draft of one or more clauses. */
export function versionInputOf(clauseId: string, draft: RefineDraft): VersionInput {
  const note = draft.note.trim();
  const extraEdits = (draft.extraEdits ?? [])
    .filter((extra) => extra.clauseId !== clauseId && extra.text.trim() !== extra.original.trim() && extra.text.trim() !== '')
    .map((extra) => ({ clauseId: extra.clauseId, newText: extra.text.trim() }));
  const includePrimary = draft.primaryChanged !== false || extraEdits.length === 0;
  const edits = includePrimary ? [{ clauseId, newText: draft.text.trim() }, ...extraEdits] : extraEdits;
  return {
    edits,
    intents: draft.intents,
    ...(note ? { note } : {}),
    ...(includePrimary && draft.usedSuggestion ? { suggestionIssueId: draft.usedSuggestion.issueId } : {}),
  };
}
