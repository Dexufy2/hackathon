import { isOpenIssue, type Issue, type Severity } from '@civic/core';

// The issue list's view and filters. The view says which issues the list holds: the open ones (new, open or
// reopened; the default), the fixed ones, or all of them. Severity and type narrow that view, and 'all' means that
// filter is off. A view is never "filtering": Clear filters turns severity and type off and keeps the view.

export type IssueType = Issue['type'];
export type IssueView = 'open' | 'fixed' | 'all';

export interface IssueFilters {
  view: IssueView;
  severity: Severity | 'all';
  type: IssueType | 'all';
}

export const NO_FILTERS: IssueFilters = { view: 'open', severity: 'all', type: 'all' };

export const SEVERITY_OPTIONS: readonly Severity[] = ['critical', 'medium', 'low'];
export const TYPE_OPTIONS: readonly IssueType[] = ['confirmed', 'judgement'];

/** Says whether an issue belongs to a view. */
export function inView(issue: Issue, view: IssueView): boolean {
  if (view === 'all') return true;
  return view === 'fixed' ? issue.status === 'fixed' : isOpenIssue(issue);
}

/** Says whether an issue is in the view and passes the severity and type filters that are on. */
export function matchesFilters(issue: Issue, filters: IssueFilters): boolean {
  return (
    inView(issue, filters.view) &&
    (filters.severity === 'all' || issue.severity === filters.severity) &&
    (filters.type === 'all' || issue.type === filters.type)
  );
}

/** Says whether severity or type is on, so Clear filters has something to clear. */
export function isFiltering(filters: IssueFilters): boolean {
  return filters.severity !== 'all' || filters.type !== 'all';
}

/** Turns severity and type off, keeping the view. */
export function clearedFilters(filters: IssueFilters): IssueFilters {
  return { ...NO_FILTERS, view: filters.view };
}
