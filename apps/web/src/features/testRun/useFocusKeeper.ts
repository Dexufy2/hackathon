import { useEffect, useRef, type RefObject } from 'react';

// Keeps the keyboard where the officer was when the screen redraws under them. When a render removes the focused
// element inside a container (a button swapped for the next state's, the map drawn afresh), the browser drops focus to
// the page. After each render of the owner, if focus was last inside the container and is now on the page or parked
// on the container itself, focus goes to the element `target` picks, such as the next state's first button or the
// same map cell. Removing an element may or may not send focusout depending on the browser, so a focusout only counts
// as the officer leaving when the element it left is still on the page.

/** Picks where focus goes back to inside the container, given the element that had it; null leaves focus alone. */
export type FocusTarget = (container: HTMLElement, lost: HTMLElement) => HTMLElement | null;

/** Puts focus back inside the container after a render removes the focused element from under the officer. */
export function useFocusKeeper(ref: RefObject<HTMLElement | null>, target: FocusTarget): void {
  const lastRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    const onFocusIn = (event: FocusEvent): void => {
      const focused = event.target as HTMLElement;
      lastRef.current = container.contains(focused) ? focused : null;
    };
    const onFocusOut = (event: FocusEvent): void => {
      const left = event.target as HTMLElement;
      queueMicrotask(() => {
        if (left.isConnected && !container.contains(document.activeElement)) lastRef.current = null;
      });
    };
    document.addEventListener('focusin', onFocusIn);
    container.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      container.removeEventListener('focusout', onFocusOut);
    };
  }, [ref]);

  useEffect(() => {
    const container = ref.current;
    const lost = lastRef.current;
    if (!container || !lost) return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== container) return;
    const next = target(container, lost);
    if (next && next !== active) next.focus();
  });
}
