import type { Issue, IssueStatus, Severity } from '@civic/core';
import { batchFixWords } from './issuesCopy';

// Step 4's batch fix: the open-issue counts and the one "Fix all open issues (N)" button. Open means new, open or
// reopened; a fixed issue is never sent.

const OPEN: readonly IssueStatus[] = ['new', 'open', 'reopened'];

export interface OpenCounts { open: number; bySeverity: Record<Severity, number> }

/** What the panel's one button says and the issues it sends. */
export interface FixAllAction { label: string; issueIds: string[] }

/** Says whether an issue can still be fixed. */
export function isOpenIssue(issue: Issue): boolean {
  return OPEN.includes(issue.status);
}

/** Counts the open issues, and the open issues of each severity. */
export function openCounts(issues: readonly Issue[]): OpenCounts {
  const bySeverity: Record<Severity, number> = { critical: 0, medium: 0, low: 0 };
  const open = issues.filter(isOpenIssue);
  for (const issue of open) bySeverity[issue.severity] += 1;
  return { open: open.length, bySeverity };
}

/** Works out the one fix button: "Fix all open issues (N)" with every open issue, or nothing when none is open. */
export function fixAllAction(issues: readonly Issue[]): FixAllAction | null {
  const open = issues.filter(isOpenIssue).map((issue) => issue.id);
  return open.length > 0 ? { label: batchFixWords.fixAllOpen(open.length), issueIds: open } : null;
}
