// Feature-local UI labels for the Test screen's live ticker, completion auto-route bar, simulation highlights, and tabs.

export const testRunUiWords = {
  autoRouteTitle: 'Test finished — ready to review',
  autoRouteNote: 'Preview the Situation Map, household impact, and citizens below, or open Issues when ready.',
  openIssuesNow: 'Open Issues',
  stayHere: 'Dismiss',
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
  citizensSubtitle: 'OpenDOSM demographic profiles evaluated with Amazon Nova 2 Lite',
  inspectCitizens: (count: number) => `Inspect all ${count} citizens`,
} as const;
