// Feature-local UI labels for the Issues step: the quick views and filters, the list header, the open issue's clause
// and Ask box, and the bar at the foot of the step with its next step. Counts use the same words as Results: an issue
// is open (new, open or reopened) or fixed, and "All" means every issue, fixed ones included.

/** "1 issue" or "7 issues", with an optional word before "issue", as in "7 open issues". */
function issueCount(count: number, kind?: string): string {
  return `${count} ${kind ? `${kind} ` : ''}${count === 1 ? 'issue' : 'issues'}`;
}

export const issuesUiWords = {
  triageLabel: 'Issue views and filters',
  quickFiltersLabel: 'Show issues',
  /** The three quick views: still open (the default), fixed, and every issue. */
  viewOpen: 'Open',
  viewFixed: 'Fixed',
  viewAll: 'All',
  /** The list header: "7 open issues", or "3 of 7 open issues" while the severity or type filter hides some. */
  listCount: (shown: number, total: number, view: 'open' | 'fixed' | 'all') => {
    const kind = view === 'all' ? undefined : view;
    return shown === total ? issueCount(total, kind) : `${shown} of ${issueCount(total, kind)}`;
  },
  /** Said when the severity or type filter leaves nothing in the chosen view. */
  noMatch: (total: number, view: 'open' | 'fixed' | 'all') =>
    `No issues match these filters. Press Clear filters to see all ${issueCount(total, view === 'all' ? undefined : view)}.`,
  /** Said when a view has no issues at all, such as Fixed before any fix round. */
  emptyView: (view: 'open' | 'fixed' | 'all') =>
    view === 'fixed' ? 'No issue is fixed yet.' : view === 'open' ? 'No open issues. Every issue found so far is fixed.' : 'No issues.',
  /** The header button that opens the Ask box in place, under the issue's title. */
  askJump: 'Ask AI',
  /** The reach line when no test citizen in this test shows the issue. */
  noReach: 'No test citizen in this test',
  /** Why an issue with no test citizen is still listed, and what to judge. */
  noReachWhy: (clauseId: string, hadWitnesses: boolean) =>
    hadWitnesses
      ? 'The test citizens who showed this issue are no longer in the current test, so none are shown below. It stays open until a retest shows whether it still happens.'
      : `No test citizen reached this case. It is listed because the wording of clause ${clauseId} can be read more than one way. Decide whether that wording needs to change.`,
  /** The clause's own words, shortened until the officer asks for all of them. */
  showWholeClause: 'Show the whole clause',
  showLessClause: 'Show less',
} as const;

/** Step 4's batch fix, pinned at the foot of the step: the open counts and the one button that opens Refine. */
export const batchFixWords = {
  panelLabel: 'Fix issues in one batch',
  heading: 'Decide what to fix',
  countsLabel: 'Open issues by severity',
  open: 'Open',
  critical: 'Critical',
  medium: 'Medium',
  low: 'Low',
  fixAllOpen: (count: number) => `Fix all open issues (${count})`,
  allSettled: 'No open issues. Every issue found so far is fixed.',
} as const;

/** Step 4 after the fix round: what the round did, why there is no second batch fix, and the way on. */
export const fixRoundWords = {
  label: 'Fix round done',
  heading: (version: number) => `Fix round done. Version ${version} has been retested.`,
  counts: (fixed: number, open: number) =>
    open === 0 ? `${issueCount(fixed)} fixed. No issues still open.` : `Issues fixed: ${fixed}. Issues still open: ${open}.`,
  why: 'The batch fix runs once per check. The report lists what is still open.',
  goToResults: 'Go to Results',
  goToReport: 'Go to Report',
} as const;
