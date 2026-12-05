import type { ClauseId, Issue, IssueStatus, PolicyVersion, Project } from '@civic/core';
import type { ClauseSource } from '@components/CitizenCard/CitizenCard';
import { stateNames } from '@constants/copy';
import type { Witness } from '@domain/issues';

// What the Issues screen reads from the saved project and an issue's witnesses: the version issues are judged on, the
// clause text a citizen card quotes, the place a public test covered, and how many issues are still open.

const OPEN_STATUSES: readonly IssueStatus[] = ['new', 'open', 'reopened'];

/** Finds the latest confirmed version: the API replays every witness on it, so its clauses are the ones quoted. */
export function latestConfirmedVersion(project: Project): PolicyVersion | undefined {
  return project.versions.filter((version) => version.confirmedAt).at(-1);
}

/** Builds the lookup a CitizenCard uses to quote the clause where a journey ended, from one version's clauses. */
export function clauseSourceOf(version: PolicyVersion | undefined): (clauseId: ClauseId) => ClauseSource | undefined {
  return (clauseId) => {
    const clause = version?.model.clauses.find((candidate) => candidate.id === clauseId);
    return clause ? { text: clause.text, page: clause.page } : undefined;
  };
}

/** Names the one place a public test covered, such as "Sarawak"; undefined for several places or an own list. */
export function testedPlace(project: Project): string | undefined {
  const population = project.population;
  if (population?.mode !== 'public' || population.states.length !== 1) return undefined;
  const [only] = population.states;
  return only ? stateNames[only] : undefined;
}

/** Counts the issues still open: new, open or reopened. */
export function openIssueCount(issues: Issue[]): number {
  return issues.filter((issue) => OPEN_STATUSES.includes(issue.status)).length;
}

/** Gives the clause every witness is blocked at, when all of them are blocked at the issue's clause. */
export function sharedBlockedClause(issue: Issue, witnesses: Witness[]): ClauseId | undefined {
  if (witnesses.length === 0) return undefined;
  const allBlocked = witnesses.every(({ journey }) => journey.outcome === 'blocked' && journey.blockedBy?.clauseId === issue.clauseId);
  return allBlocked ? issue.clauseId : undefined;
}
