import type { ReactNode } from 'react';
import { cn } from '@utils/cn';

// One work panel of a screen: a pinned header, one body that is the panel's only scroller, and a pinned action bar.
// It fills its grid cell, so a screen lays its panels out in a grid and the page itself never scrolls. A body of plain
// text has nothing to tab to, so bodyLabel makes the body itself a labelled, focusable region the keyboard can scroll.

export interface PaneProps {
  /** The pinned top: the panel's h2 title, its count line, its filters. */
  header: ReactNode;
  /** The body, the only part that scrolls. */
  children: ReactNode;
  /** The pinned action bar; left out, there is no bar. */
  actions?: ReactNode;
  /** Classes for the body; they win over its default 16 px padding, so "p-0" gives full-bleed rows. */
  bodyClassName?: string;
  /** Names the body and makes it focusable (a labelled region), for bodies of plain text the keyboard must scroll. */
  bodyLabel?: string;
  className?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

/** Lays out a panel as a pinned header, a scrolling body and, when given, a pinned action bar. */
export function Pane({ header, children, actions, bodyClassName, bodyLabel, className, ...labels }: PaneProps) {
  return (
    <section
      {...labels}
      className={cn('flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-panel border border-hairline bg-panel', className)}
    >
      <div data-slot="pane-header" className="flex-none border-b border-hairline px-4 py-3">
        {header}
      </div>
      <div
        data-slot="pane-body"
        role={bodyLabel ? 'region' : undefined}
        aria-label={bodyLabel}
        tabIndex={bodyLabel ? 0 : undefined}
        className={cn('relative min-h-0 flex-1 overflow-auto px-4 py-3', bodyClassName)}
      >
        {children}
      </div>
      {actions && (
        <div data-slot="pane-actions" className="flex flex-none flex-wrap items-center gap-3 border-t border-hairline bg-panel px-4 py-3">
          {actions}
        </div>
      )}
    </section>
  );
}
