// Feature-local UI labels for the Issues triage bar (overview, quick chips, More filters) and workspace helper sections.

export const issuesUiWords = {
  triageLabel: 'Issue summary and filters',
  quickFiltersLabel: 'Quick filters',
  all: 'All',
  critical: 'Critical',
  judgement: 'Needs judgement',
  open: 'Open',
  fixed: 'Fixed',
  allOpenOption: 'All open',
  moreFilters: 'More filters',
  /** Read by screen readers inside the More filters badge, as in "2 filters on". */
  activeFilters: (count: number) => `${count} ${count === 1 ? 'filter' : 'filters'} on`,
  askHelperNote: 'Ask a follow-up question grounded in this clause and its affected test citizens.',
} as const;
