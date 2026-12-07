import { cn } from '@utils/cn';
import { testRunUiWords } from './testRunCopy';

// Segmented view switcher for a finished or stopped test run: lets the officer jump between Overview & Map, All
// Citizens, and the full Activity Log with live counts and clear keyboard focus.

export type TestViewTab = 'overview' | 'citizens' | 'activity';

interface TestViewTabsProps {
  activeTab: TestViewTab;
  onChange: (tab: TestViewTab) => void;
  citizenCount: number;
  activityCount: number;
  panelId: string;
}

interface TabItem {
  id: TestViewTab;
  label: string;
  count?: number;
}

/** Renders the segmented view tabs for finished or stopped test runs. */
export function TestViewTabs({ activeTab, onChange, citizenCount, activityCount, panelId }: TestViewTabsProps) {
  const tabs: TabItem[] = [
    { id: 'overview', label: testRunUiWords.overviewTab },
    ...(citizenCount > 0 ? [{ id: 'citizens' as const, label: testRunUiWords.citizensTab, count: citizenCount }] : []),
    { id: 'activity', label: testRunUiWords.activityTab, count: activityCount },
  ];

  return (
    <div
      role="tablist"
      aria-label={testRunUiWords.viewSwitcherLabel}
      className="flex flex-wrap items-center gap-1.5 border-b border-hairline pb-2.5"
    >
      {tabs.map((tab) => {
        const selected = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`test-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={panelId}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-control border px-3.5 py-1.5 text-table font-semibold transition-colors',
              selected
                ? 'border-signboard bg-signboard text-panel'
                : 'border-transparent text-ink-muted hover:border-hairline hover:bg-panel hover:text-ink',
            )}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  'inline-flex min-w-5 items-center justify-center rounded-tag px-1.5 py-0.5 font-num text-caption tabular-nums',
                  selected ? 'bg-panel/20 text-panel' : 'bg-subtle text-ink-muted',
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
