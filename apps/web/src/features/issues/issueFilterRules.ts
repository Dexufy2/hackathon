import type { Issue, IssueStatus, Severity } from '@civic/core';

// The issue list's three filters: severity, type ("Confirmed by rules", "Needs your judgement") and status (including
// 'open_all' for every still-open issue: new, open or reopened). 'all' means the filter is off, except that a status of
// 'all' leaves out fixed issues: once a refine fixes them they leave the list, and the Fixed filter brings them back.

export type IssueType = Issue['type'];
export type StatusFilter = IssueStatus | 'open_all' | 'all';

export interface IssueFilters {
  severity: Severity | 'all';
  type: IssueType | 'all';
  status: StatusFilter;
}

export interface IssueSummary {
  total: number;
  critical: number;
  judgement: number;
  open: number;
  fixed: number;
}

export const NO_FILTERS: IssueFilters = { severity: 'all', type: 'all', status: 'all' };

export const SEVERITY_OPTIONS: readonly Severity[] = ['critical', 'medium', 'low'];
export const TYPE_OPTIONS: readonly IssueType[] = ['confirmed', 'judgement'];
export const STATUS_OPTIONS: readonly IssueStatus[] = ['new', 'open', 'reopened', 'fixed'];

const OPEN_STATUSES: readonly IssueStatus[] = ['new', 'open', 'reopened'];

/** Says whether an issue passes every filter that is on. */
export function matchesFilters(issue: Issue, filters: IssueFilters): boolean {
  const statusMatches =
    (filters.status === 'all' && issue.status !== 'fixed') ||
    (filters.status === 'open_all' ? OPEN_STATUSES.includes(issue.status) : issue.status === filters.status);
  return (
    (filters.severity === 'all' || issue.severity === filters.severity) &&
    (filters.type === 'all' || issue.type === filters.type) &&
    statusMatches
  );
}

/** Says whether any filter is on, so Clear filters has something to clear. */
export function isFiltering(filters: IssueFilters): boolean {
  return filters.severity !== 'all' || filters.type !== 'all' || filters.status !== 'all';
}

/** Counts how many of the three filters are on, for the More filters badge. */
export function activeFilterCount(filters: IssueFilters): number {
  return [filters.severity, filters.type, filters.status].filter((value) => value !== 'all').length;
}

/** Computes executive triage counts across all issues for the top summary bar. */
export function summarizeIssues(issues: readonly Issue[]): IssueSummary {
  let critical = 0;
  let judgement = 0;
  let open = 0;
  let fixed = 0;
  for (const issue of issues) {
    if (issue.severity === 'critical') critical += 1;
    if (issue.type === 'judgement') judgement += 1;
    if (issue.status === 'fixed') fixed += 1;
    else if (OPEN_STATUSES.includes(issue.status)) open += 1;
  }
  return { total: issues.length, critical, judgement, open, fixed };
}
