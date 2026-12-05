import type { Issue, IssueStatus, Severity } from '@civic/core';

// The issue list's three filters: severity, type ("Confirmed by rules", "Needs your judgement") and status. 'all'
// means the filter is off. The option lists are in the order the selects show them.

export type IssueType = Issue['type'];

export interface IssueFilters {
  severity: Severity | 'all';
  type: IssueType | 'all';
  status: IssueStatus | 'all';
}

export const NO_FILTERS: IssueFilters = { severity: 'all', type: 'all', status: 'all' };

export const SEVERITY_OPTIONS: readonly Severity[] = ['critical', 'medium', 'low'];
export const TYPE_OPTIONS: readonly IssueType[] = ['confirmed', 'judgement'];
export const STATUS_OPTIONS: readonly IssueStatus[] = ['new', 'open', 'reopened', 'fixed'];

/** Says whether an issue passes every filter that is on. */
export function matchesFilters(issue: Issue, filters: IssueFilters): boolean {
  return (
    (filters.severity === 'all' || issue.severity === filters.severity) &&
    (filters.type === 'all' || issue.type === filters.type) &&
    (filters.status === 'all' || issue.status === filters.status)
  );
}

/** Says whether any filter is on, so Clear filters has something to clear. */
export function isFiltering(filters: IssueFilters): boolean {
  return filters.severity !== 'all' || filters.type !== 'all' || filters.status !== 'all';
}
