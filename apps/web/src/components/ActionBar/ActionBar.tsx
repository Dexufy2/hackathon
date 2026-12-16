import type { ComponentProps } from 'react';
import { actionBarWords } from '@constants/copy';
import { cn } from '@utils/cn';

// A screen's action bar, pinned to the foot of the window while the screen scrolls, so its way back and its next step
// are always in the same place on every step. An upward shadow lifts it off the content passing beneath. Put it last
// in the screen's outermost column (a sibling of any two-panel grid, never inside one panel, and never inside a box
// with overflow hidden or auto, which would stop it pinning): at the end of the page it settles into place below the
// content. It is never printed.
//
// Layout: ActionBarLead on the left holds the way back or a short status ("7 open issues"); ActionBarActions on the
// right holds the actions, secondary first and the one primary action last, so the primary always sits bottom right.
// Plain children still work, as Prepare and Population use it.

/** Draws the pinned action bar as a named region, "Next step" unless an aria-label is given. */
export function ActionBar({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      aria-label={actionBarWords.label}
      {...props}
      className={cn(
        'sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 rounded-panel border border-hairline bg-panel px-4 py-3 shadow-[0_-4px_16px_rgb(21_32_46/0.08)] sm:px-5 sm:py-3.5 design:px-6 print:hidden',
        className,
      )}
    />
  );
}

/** The bar's left side: the way back, or one short line of status. It may shrink and wrap; it never pushes the actions off. */
export function ActionBarLead({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={cn('flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-table text-ink-muted', className)} />;
}

/** The bar's right side: secondary actions first, then the one primary action last, at the bottom right. */
export function ActionBarActions({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={cn('ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-2', className)} />;
}
