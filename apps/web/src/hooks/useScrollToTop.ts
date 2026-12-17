import { useLayoutEffect } from 'react';

// The page scrolls on the window, and a client-side route change keeps the old scroll position. Screens call this
// with a key that names what is on view, so a new step or a new panel opens at its top instead of mid-page.

/** Scrolls the window to the very top on mount and whenever the key changes, before the browser paints. */
export function useScrollToTop(key: unknown): void {
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [key]);
}
