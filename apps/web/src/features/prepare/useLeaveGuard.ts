import { useEffect } from 'react';
import { useBlocker } from 'react-router';
import type { LeaveQuestion } from './PrepareScreen';

// Asks before the officer leaves Prepare with Clarify words typed but not saved: a move to another screen is held
// until they choose "Leave without saving" or Cancel, and closing or reloading the tab gets the browser's own warning.
// Needs the app's data router (createBrowserRouter), which is why PrepareRoute uses it and PrepareScreen does not.

/** Holds a move away while the given clauses have unsaved words; returns the question to show while one is held. */
export function useLeaveGuard(unsavedClauses: string[]): LeaveQuestion | null {
  const unsaved = unsavedClauses.length > 0;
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
  return { clauseIds: unsavedClauses, onLeave: () => blocker.proceed(), onStay: () => blocker.reset() };
}
