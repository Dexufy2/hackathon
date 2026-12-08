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

/** Step 4's batch remediation: the open-issue counts and the one fix button that opens Refine. */
export const batchFixWords = {
  panelLabel: 'Fix issues in one batch',
  heading: 'Decide what to fix',
  countsLabel: 'Open issues by severity',
  open: 'Open',
  critical: 'Critical',
  medium: 'Medium',
  low: 'Low',
  fixAllOpen: (count: number) => `Fix all open issues (${count})`,
  lead: 'AI will propose amendments for your review. Your policy will not change yet.',
  allSettled: 'No open issues. Every issue found so far is fixed.',
} as const;
