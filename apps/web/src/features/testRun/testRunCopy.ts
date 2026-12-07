// Feature-local UI labels for the Test screen's live ticker, results verdict, simulation highlights, and tabs.

/** Says how many households would be blocked, as in "about 18%", "fewer than 1%" or "none". */
function blockedShare(pct: number): string {
  if (pct <= 0) return 'no';
  if (pct < 1) return 'fewer than 1% of';
  return `about ${Math.round(pct)}% of`;
}

/** Counts issues with their critical ones: "4 issues found (2 critical)", "1 issue found, not critical". */
function issuesFound(total: number, critical: number): string {
  const found = `${total} ${total === 1 ? 'issue' : 'issues'} found`;
  if (critical === 0) return `${found}, none critical`;
  return `${found} (${critical} critical)`;
}

/** What the verdict line is made from: the run's version, the blocked share when the household estimate ran, and the
 * issues the run still sees. */
export interface VerdictFacts { version: number; blockedPct?: number; issues: number; critical: number }

export const testRunUiWords = {
  /** The one-line headline above finished results, as in "Version 1: about 18% of households would be blocked.
   * 4 issues found (2 critical)." */
  verdict: ({ version, blockedPct, issues, critical }: VerdictFacts) => {
    const households = blockedPct === undefined ? '' : ` ${blockedShare(blockedPct)} households would be blocked.`;
    const found = issues === 0 ? 'No issues found in what we tested.' : `${issuesFound(issues, critical)}.`;
    return `Version ${version}:${households} ${found}`;
  },
  verdictNoteIssues: 'The map, household estimate and citizens below show how the test got there.',
  verdictNoteClear: 'Check What we did not test in the report before you rely on this.',
  reviewIssues: 'Review issues',
  goToReport: 'Go to Report',
  viewSwitcherLabel: 'Test views',
  overviewTab: 'Overview & Map',
  citizensTab: 'All Citizens',
  activityTab: 'Activity Log',
  liveBadge: 'Live',
  liveStageNote: 'Simulating Malaysian household profiles from OpenDOSM with Amazon Nova 2 Lite',
  liveRoundLabel: (round: number, total: number) => `Round ${Math.max(1, round)} of ${total}`,
  latestLabel: 'Latest',
  waitingForUpdates: 'Waiting for first citizen result…',
  recentActivity: 'Recent activity',
  viewFullLog: 'View full log',
  citizensSubtitle: 'Each simulated citizen walks through every step of the policy, from DOSM-based profiles',
  inspectCitizens: (count: number) => `Inspect all ${count} citizens`,
} as const;
