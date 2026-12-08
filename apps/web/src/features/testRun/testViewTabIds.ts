// The completed overview's five tabs, in order, and the ids that tie each tab to its panel.

export type TestViewTab = 'overview' | 'population' | 'citizens' | 'coverage' | 'run';

export const TEST_VIEW_TABS: TestViewTab[] = ['overview', 'population', 'citizens', 'coverage', 'run'];

/** The ids that tie a tab to its panel. */
export function tabIds(tab: TestViewTab): { tab: string; panel: string } {
  return { tab: `test-tab-${tab}`, panel: `test-panel-${tab}` };
}
