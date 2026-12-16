import { useRef, type KeyboardEvent } from 'react';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';
import { overviewWords } from './testRunCopy';
import { TEST_VIEW_TABS, tabIds, type TestViewTab } from './testViewTabIds';

export type { TestViewTab } from './testViewTabIds';

// The completed overview's five tabs as an ARIA tablist, Overview first and selected by default: arrow keys, Home
// and End move between tabs and select as they go, and only the selected tab sits in the Tab order.

interface TestViewTabsProps {
  activeTab: TestViewTab;
  onChange: (tab: TestViewTab) => void;
  /** Counts shown beside a tab's name, such as the number of citizens. */
  counts?: Partial<Record<TestViewTab, number>>;
}

/** Shows the five result tabs. */
export function TestViewTabs({ activeTab, onChange, counts = {} }: TestViewTabsProps) {
  const buttons = useRef(new Map<TestViewTab, HTMLButtonElement>());

  /** Moves selection and focus with the arrow keys, Home and End. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TEST_VIEW_TABS.indexOf(activeTab);
    const moves: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TEST_VIEW_TABS.length - 1 };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = TEST_VIEW_TABS[(to + TEST_VIEW_TABS.length) % TEST_VIEW_TABS.length];
    if (!next) return;
    onChange(next);
    buttons.current.get(next)?.focus();
  };

  return (
    <div className="min-w-0 border-b border-hairline">
      <div role="tablist" aria-label={overviewWords.tabsLabel} onKeyDown={onKeyDown} className="-mb-px flex min-w-0 max-w-full gap-x-0.5 overflow-x-auto sm:gap-x-1">
        {TEST_VIEW_TABS.map((tab) => {
          const selected = tab === activeTab;
          const ids = tabIds(tab);
          const count = counts[tab];
          return (
            <button
              key={tab}
              ref={(element) => {
                if (element) buttons.current.set(tab, element);
                else buttons.current.delete(tab);
              }}
              type="button"
              role="tab"
              id={ids.tab}
              aria-selected={selected}
              aria-controls={ids.panel}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab)}
              className={cn(
                'relative inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-2 text-table font-semibold whitespace-nowrap transition-colors sm:px-3',
                selected ? 'border-signboard text-signboard' : 'border-transparent text-ink-muted hover:border-control hover:text-ink',
              )}
            >
              {overviewWords.tabs[tab]}
              {count !== undefined && (
                <span className={cn(figureTextClass, 'rounded-tag bg-subtle px-1.5 py-0.5 text-caption text-ink-muted')}>{count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
