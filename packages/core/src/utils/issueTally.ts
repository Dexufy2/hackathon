import type { Issue, IssueStatus } from '../types/issue.js';

// One way to count the issue register, so Test, Issues, Results and the report never disagree. An issue, once found,
// stays on the register: it is open (new, open or reopened) or fixed, so found = open + fixed. A test step counts the
// issues its own version's test saw (issuesSeenIn); retests of later versions may since have fixed some of them, which
// the open and fixed counts of the same tally show. Severity is fixed when an issue is found, so "critical" means the
// same issue on every screen whether or not it is fixed yet.

const OPEN_STATUSES: readonly IssueStatus[] = ['new', 'open', 'reopened'];

export interface IssueTally {
  /** Every issue counted, fixed or not: found = open + fixed. */
  found: number;
  /** Still to fix: new, open or reopened. */
  open: number;
  fixed: number;
  /** Critical issues among those found, fixed or not. */
  critical: number;
  /** Critical issues still open. */
  criticalOpen: number;
  /** Issues the rules can't decide, which need the officer's judgement. */
  judgement: number;
}

/** Says whether an issue is still to fix: new, open or reopened. */
export function isOpenIssue(issue: Pick<Issue, 'status'>): boolean {
  return OPEN_STATUSES.includes(issue.status);
}

/**
 * The issues a version's test saw: those whose history has an unfixed entry for that version. An issue saved without
 * history counts when it was first seen in or before that version. Issues a later retest found are left out.
 */
export function issuesSeenIn(issues: readonly Issue[], version: number): Issue[] {
  return issues.filter((issue) => {
    if (issue.history.length === 0) return issue.firstSeenVersion <= version;
    return issue.history.some((entry) => entry.version === version && entry.status !== 'fixed');
  });
}

/** Counts issues the one way every screen and the report count them. */
export function issueTally(issues: readonly Issue[]): IssueTally {
  const open = issues.filter(isOpenIssue);
  const critical = issues.filter((issue) => issue.severity === 'critical');
  return {
    found: issues.length,
    open: open.length,
    fixed: issues.filter((issue) => issue.status === 'fixed').length,
    critical: critical.length,
    criticalOpen: critical.filter(isOpenIssue).length,
    judgement: issues.filter((issue) => issue.type === 'judgement').length,
  };
}
