import type { ReactNode } from 'react';
import { cn } from '@utils/cn';

// A work panel of a screen: header, body, and optional footer action bar. By default a Pane grows naturally with its
// content so the page scrolls smoothly without nested scrollbar traps. Pass `scrollable` only for bounded reference
// panels or long live logs (such as a sticky PDF viewer or an activity feed) that genuinely need internal scrolling.

export interface PaneProps {
  /** The top band: the panel's h2 title, count line, or controls. */
  header: ReactNode;
  /** The panel body. */
  children: ReactNode;
  /** Optional footer action bar; left out, there is no bar. */
  actions?: ReactNode;
  /** Opt-in bounded scroll mode for sticky reference panes or long activity logs. Defaults to natural document flow. */
  scrollable?: boolean;
  /** Classes for the body; they win over default padding, so "p-0" gives full-bleed rows or tables. */
  bodyClassName?: string;
  /** Names the body and makes it a focusable labelled region, for screen readers and keyboard scrolling. */
  bodyLabel?: string;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

/** Lays out a panel section with header, naturally flowing (or optionally scrollable) body, and optional action bar. */
export function Pane({ header, children, actions, scrollable = false, bodyClassName, bodyLabel, className, ...labels }: PaneProps) {
  return (
    <section
      {...labels}
      className={cn(
        'flex min-w-0 flex-col rounded-panel border border-hairline bg-panel',
        scrollable && 'min-h-0 overflow-hidden',
        className,
      )}
    >
      <div data-slot="pane-header" className="flex-none border-b border-hairline px-5 py-4 design:px-6">
        {header}
      </div>
      <div
        data-slot="pane-body"
        role={bodyLabel ? 'region' : undefined}
        aria-label={bodyLabel}
        tabIndex={bodyLabel ? 0 : undefined}
        className={cn(
          'relative px-5 py-5 design:px-6',
          scrollable && 'min-h-0 flex-1 overflow-auto',
          bodyClassName,
        )}
      >
        {children}
      </div>
      {actions && (
        <div
          data-slot="pane-actions"
          className="flex flex-none flex-wrap items-center gap-3 rounded-b-panel border-t border-hairline bg-subtle/60 px-5 py-4 design:px-6"
        >
          {actions}
        </div>
      )}
    </section>
  );
}
