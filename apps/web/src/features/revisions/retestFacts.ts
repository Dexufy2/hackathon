import type { ChangeIntent, Issue, PolicyVersion, ProjectResponse as Project } from '@civic/core';

// What the Results screen reads from the project: the latest confirmed version, whether it still needs its retest, and
// the change between it and the version before.

/** One changed clause: its wording in the version before and in the retested version. */
export interface ChangedClause { clauseId: string; page?: number; before: string; after: string }

/** What changed between the two versions a retest compares, for the read-only change panel. */
export interface RetestChange {
  fromVersion: number;
  toVersion: number;
  clauses: ChangedClause[];
  intents: ChangeIntent[];
  note?: string;
  /** When the new version's reading was confirmed. */
  confirmedAt?: string;
  /** Every edit was the AI's suggestion word for word. */
  aiSuggested?: boolean;
  /** The issues on the changed clauses, such as CZ-001. */
  issueIds: string[];
}

/** Finds the latest version whose reading is confirmed. */
export function latestConfirmed(project: Project): PolicyVersion | undefined {
  return project.versions.filter((version) => version.confirmedAt).at(-1);
}

/** Says whether the latest confirmed version (2 or later) has no retest yet. */
export function needsRetest(project: Project): boolean {
  const latest = latestConfirmed(project);
  if (!latest || latest.number < 2) return false;
  return project.retests.at(-1)?.toVersion !== latest.number;
}

/** Builds the change from fromVersion to toVersion: each edited clause's two wordings, the intents and the issues. */
export function retestChangeOf(project: Project, fromVersion: number, toVersion: number): RetestChange | undefined {
  const from = project.versions.find((version) => version.number === fromVersion);
  const to = project.versions.find((version) => version.number === toVersion);
  if (!from || !to) return undefined;
  const clauses = to.editedClauseIds.map((clauseId) => {
    const before = from.model.clauses.find((clause) => clause.id === clauseId);
    const after = to.model.clauses.find((clause) => clause.id === clauseId);
    return { clauseId, page: before?.page ?? after?.page, before: before?.text ?? '', after: after?.text ?? '' };
  });
  return {
    fromVersion, toVersion, clauses,
    intents: to.intent ?? [],
    note: to.intentNote,
    confirmedAt: to.confirmedAt,
    aiSuggested: to.aiSuggested,
    issueIds: issuesOnClauses(project, to.editedClauseIds).map((issue) => issue.id),
  };
}

/** Finds the issues whose clause is one of these. */
function issuesOnClauses(project: Project, clauseIds: string[]): Issue[] {
  return project.issues.filter((issue) => clauseIds.includes(issue.clauseId));
}

/** The location state Refine sends when it has just run the retest, so the table plays its motion once. */
export const freshRetestState = { freshRetest: true } as const;

/** Says whether the screen was opened straight after its retest ran, from the location state. */
export function arrivedFresh(state: unknown): boolean {
  return typeof state === 'object' && state !== null && (state as { freshRetest?: unknown }).freshRetest === true;
}
