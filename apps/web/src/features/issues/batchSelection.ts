import type { Issue, IssueStatus, Severity } from '@civic/core';
import { batchFixWords } from './issuesCopy';

// Step 4's batch selection: which open issues the officer is about to fix, what the primary button says for that
// choice, and the counts above it. Open means new, open or reopened; a fixed issue can't be picked.

const OPEN: readonly IssueStatus[] = ['new', 'open', 'reopened'];

export interface OpenCounts { open: number; bySeverity: Record<Severity, number> }

/** What the panel's buttons do for the current selection. */
export interface BatchAction {
  /** The primary button's label and the issues it sends. */
  primary: { label: string; issueIds: string[] } | null;
  /** The secondary "Fix all open issues" button, when it would send more than the primary. */
  allOpen: { label: string; issueIds: string[] } | null;
}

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

/** The selection the screen starts with: the asked ids that are still open, else every open critical issue. */
export function initialSelection(issues: readonly Issue[], asked?: readonly string[]): Set<string> {
  const open = issues.filter(isOpenIssue);
  if (asked && asked.length > 0) return new Set(open.filter((issue) => asked.includes(issue.id)).map((issue) => issue.id));
  return new Set(open.filter((issue) => issue.severity === 'critical').map((issue) => issue.id));
}

/** Keeps only the selected ids that are still open, in list order. */
export function selectedOpenIds(issues: readonly Issue[], selected: ReadonlySet<string>): string[] {
  return issues.filter((issue) => isOpenIssue(issue) && selected.has(issue.id)).map((issue) => issue.id);
}

/** Works out the buttons: "Fix all critical issues (N)" when the selection is exactly the open critical issues,
 * "Fix selected issues (N)" for any other selection, and "Fix all open issues (N)" beside or in place of it. */
export function batchAction(issues: readonly Issue[], selected: ReadonlySet<string>): BatchAction {
  const open = issues.filter(isOpenIssue).map((issue) => issue.id);
  if (open.length === 0) return { primary: null, allOpen: null };
  const critical = issues.filter((issue) => isOpenIssue(issue) && issue.severity === 'critical').map((issue) => issue.id);
  const picked = selectedOpenIds(issues, selected);
  const allOpen = { label: batchFixWords.fixAllOpen(open.length), issueIds: open };
  if (picked.length === 0) return { primary: allOpen, allOpen: null };
  const isCritical = critical.length > 0 && picked.length === critical.length && critical.every((id) => picked.includes(id));
  const label = isCritical ? batchFixWords.fixCritical(picked.length) : batchFixWords.fixSelected(picked.length);
  return { primary: { label, issueIds: picked }, allOpen: picked.length < open.length ? allOpen : null };
}
