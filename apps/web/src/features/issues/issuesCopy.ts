// Feature-local UI labels for the Issues triage bar (overview, quick chips, filters) and workspace helper sections.

export const issuesUiWords = {
  triageLabel: 'Issue summary and filters',
  quickFiltersLabel: 'Quick filters',
  all: 'All',
  fixed: 'Fixed',
  allOpenOption: 'All open',
  /** The status filter switched off: every issue but the fixed ones, which the Fixed option shows. */
  anyButFixedOption: 'Any status but fixed',
  /** The issue header's button that opens the Ask about this issue card below. */
  askJump: 'Ask AI',
  askHelperNote: 'Ask a follow-up question grounded in this clause and its affected test citizens.',
} as const;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Step 4's batch remediation: the open-issue counts, the selection and the fix buttons that open Refine. */
export const batchFixWords = {
  panelLabel: 'Fix issues in one batch',
  heading: 'Decide what to fix',
  countsLabel: 'Open issues by severity',
  open: 'Open',
  critical: 'Critical',
  medium: 'Medium',
  low: 'Low',
  /** The primary button when the selection is every open critical issue, as in "Fix all critical issues (2)". */
  fixCritical: (count: number) => `Fix all critical issues (${count})`,
  fixSelected: (count: number) => `Fix selected issues (${count})`,
  fixAllOpen: (count: number) => `Fix all open issues (${count})`,
  lead: 'AI will propose amendments for your review. Your policy will not change yet.',
  selectedLine: (selected: number, open: number) => `${plural(selected, 'issue', 'issues')} of ${open} open selected`,
  noneSelected: 'No issue selected. Tick issues in the list, or fix every open issue.',
  allSettled: 'No open issues. Every issue found so far is fixed.',
  /** The checkbox beside an open issue in the list, read to screen readers. */
  include: (issueId: string) => `Include ${issueId} in the fix`,
  selectCritical: 'Select critical',
  clearSelection: 'Clear selection',
} as const;
