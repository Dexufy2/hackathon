import type { ComponentProps } from 'react';
import { cn } from '@utils/cn';

// A screen's action bar, pinned to the foot of the window while the screen scrolls, so its way back and its main
// action are always in reach. An upward shadow lifts it off the content passing beneath. Put it last in the screen's
// column: at the end of the page it settles into place below the content. Prepare and Population share it.

/** Draws the pinned action bar; given an aria-label, it is a named region. */
export function ActionBar({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      {...props}
      className={cn(
        'sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 rounded-panel border border-hairline bg-panel px-4 py-3 shadow-[0_-4px_16px_rgb(21_32_46/0.08)] sm:px-5 sm:py-3.5 design:px-6',
        className,
      )}
    />
  );
}
