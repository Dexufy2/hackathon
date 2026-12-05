import { useEffect } from 'react';
import { useBlocker } from 'react-router';
import type { LeaveQuestion } from './RefineActions';

// Asks before the officer leaves Refine with words not saved: a changed clause wording, or Clarify words typed into a
// question. A move to another screen is held until they choose "Leave without saving" or Cancel, and closing or
// reloading the tab gets the browser's own warning. Needs the app's data router, which is why RefineRoute uses it and
// RefineScreen does not.

/** Holds a move away while unsaved is true; returns the question to show while one is held. */
export function useLeaveGuard(unsaved: boolean): LeaveQuestion | null {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => unsaved && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  // The words were saved or cleared while the question was open: drop the question and stay, so nothing moves unasked.
  useEffect(() => {
    if (blocker.state === 'blocked' && !unsaved) blocker.reset();
  }, [blocker, unsaved]);

  if (blocker.state !== 'blocked') return null;
  return { onLeave: () => blocker.proceed(), onStay: () => blocker.reset() };
}
