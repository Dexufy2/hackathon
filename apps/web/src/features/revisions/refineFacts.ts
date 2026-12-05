import type { ClauseId, Issue, PolicyVersion, Project } from '@civic/core';
import type { ClauseSource } from '@components/CitizenCard/CitizenCard';
import type { VersionInput } from '@domain/revisions';
import { latestConfirmed, needsRetest } from './retestFacts';
import type { RefineDraft } from './useRefineDraft';

// What the Refine screen reads from the project: which issue to work on, the version a change would start from, a
// version already made but not yet retested, how to quote a clause, and what a job's AI calls cost.

/** Picks the issue to refine: one on the clause of a version still waiting for its retest, else the one in the
 * address, else the first issue still open. */
export function issueToRefine(project: Project, asked: string | null): Issue | undefined {
  const waiting = versionAwaitingRetest(project)?.version.editedClauseIds ?? [];
  const onWaiting = project.issues.find((issue) => waiting.includes(issue.clauseId));
  if (onWaiting) return onWaiting;
  if (asked) return project.issues.find((issue) => issue.id === asked);
  return project.issues.find((issue) => issue.status !== 'fixed');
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

/** Builds the API's request for a new version from the draft of one clause. */
export function versionInputOf(clauseId: string, draft: RefineDraft): VersionInput {
  const note = draft.note.trim();
  return {
    edits: [{ clauseId, newText: draft.text.trim() }],
    intents: draft.intents,
    ...(note ? { note } : {}),
    ...(draft.usedSuggestion ? { suggestionIssueId: draft.usedSuggestion.issueId } : {}),
  };
}
