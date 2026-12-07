import { useRef, type KeyboardEvent } from 'react';
import { cn } from '@utils/cn';
import type { ReviewTab } from './reviewFacts';

// The review panel's three tabs as an ARIA tablist: arrow keys, Home and End move between them and select as they
// go (automatic activation), and only the selected tab sits in the Tab order.

export interface TabItem {
  value: ReviewTab;
  label: string;
}

export interface ReviewTabsProps {
  label: string;
  tabs: TabItem[];
  selected: ReviewTab;
  onSelect: (tab: ReviewTab) => void;
  idOf: (tab: ReviewTab) => { tab: string; panel: string };
}

/** Draws the tablist; each tab names the panel it controls. */
export function ReviewTabs({ label, tabs, selected, onSelect, idOf }: ReviewTabsProps) {
  const buttons = useRef(new Map<ReviewTab, HTMLButtonElement>());

  /** Moves selection and focus with the arrow keys, Home and End. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((tab) => tab.value === selected);
    const moves: Record<string, number> = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    const to = moves[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    if (!next) return;
    onSelect(next.value);
    buttons.current.get(next.value)?.focus();
  };

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="-mb-px flex min-w-0 max-w-full gap-x-0.5 overflow-x-auto sm:gap-x-1">
      {tabs.map((tab) => {
        const isSelected = tab.value === selected;
        const ids = idOf(tab.value);
        return (
          <button
            key={tab.value}
            ref={(element) => {
              if (element) buttons.current.set(tab.value, element);
              else buttons.current.delete(tab.value);
            }}
            type="button"
            role="tab"
            id={ids.tab}
            aria-selected={isSelected}
            aria-controls={ids.panel}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onSelect(tab.value)}
            className={cn(
              'relative inline-flex h-11 shrink-0 cursor-pointer items-center border-b-2 px-2 text-table sm:px-3 font-semibold whitespace-nowrap tabular-nums transition-colors',
              isSelected ? 'border-signboard text-signboard' : 'border-transparent text-ink-muted hover:border-control hover:text-ink',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
