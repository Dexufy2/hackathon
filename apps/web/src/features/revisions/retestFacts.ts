import type { ChangeIntent, Issue, IssueStatus, PolicyVersion, Project, RetestResult } from '@civic/core';
import { changedAway } from './transitionRows';

// What the Retest screen reads from the project: the latest confirmed version, whether it still needs its retest, the
// change between it and the version before, and the issues on the changed clauses with when each was marked fixed.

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

/** One issue on a changed clause, with when it was marked fixed if it was, and whether the version reads its clause as unclear. */
export interface IssueToSettle { issue: Issue; fixedAt?: string; clauseUnclear?: boolean }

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

/** Lists the issues on the clauses the version changed, each with when it was marked fixed and whether the version
 * still reads its clause as unclear (what settles a wording issue). */
export function issuesToSettle(project: Project, toVersion: number): IssueToSettle[] {
  const version = project.versions.find((candidate) => candidate.number === toVersion);
  const unclear = (clauseId: string) => version?.model.readings.find((reading) => reading.clauseId === clauseId)?.status === 'unclear';
  return issuesOnClauses(project, version?.editedClauseIds ?? []).map((issue) => ({
    issue,
    fixedAt: fixedAtOf(project, issue),
    clauseUnclear: unclear(issue.clauseId),
  }));
}

/** Finds the issues whose clause is one of these. */
function issuesOnClauses(project: Project, clauseIds: string[]): Issue[] {
  return project.issues.filter((issue) => clauseIds.includes(issue.clauseId));
}

/** Finds when a fixed issue was last marked fixed, from the project's approvals. */
function fixedAtOf(project: Project, issue: Issue): string | undefined {
  if (issue.status !== 'fixed') return undefined;
  return project.approvals.filter((approval) => approval.what === `Marked ${issue.id} as fixed`).at(-1)?.at;
}

const OPEN_STATUSES: readonly IssueStatus[] = ['new', 'open', 'reopened'];

/** What the one-line verdict at the top of Results says: what the version fixed and what still needs the officer. */
export interface RetestVerdictFacts {
  version: number;
  /** Test citizens the version moved from blocked to Can claim. */
  fixed: number;
  /** Citizens the change took the claim away from, still waiting for This is intended or Fix this in the next version. */
  sideEffects: number;
  /** Issues still new, open or reopened anywhere in the policy check. */
  openIssues: number;
}

/** Works out the Results verdict for the latest retest. */
export function retestVerdictOf(project: Project, result: RetestResult): RetestVerdictFacts {
  const decided = new Set((result.decisions ?? []).map((decision) => decision.citizenId));
  return {
    version: result.toVersion,
    fixed: result.counts.fixed,
    sideEffects: changedAway(result).filter((transition) => !decided.has(transition.citizenId)).length,
    openIssues: project.issues.filter((issue) => OPEN_STATUSES.includes(issue.status)).length,
  };
}

/** Says whether nothing is left for the officer after this retest, so Report becomes the next step. */
export function nothingLeftOpen(verdict: RetestVerdictFacts): boolean {
  return verdict.sideEffects === 0 && verdict.openIssues === 0;
}

/** The location state Refine sends when it has just run the retest, so the table plays its motion once. */
export const freshRetestState = { freshRetest: true } as const;

/** Says whether the screen was opened straight after its retest ran, from the location state. */
export function arrivedFresh(state: unknown): boolean {
  return typeof state === 'object' && state !== null && (state as { freshRetest?: unknown }).freshRetest === true;
}
