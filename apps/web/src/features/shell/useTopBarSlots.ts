import { useCallback, useState } from 'react';

// The status line and title belong to one screen of one project, so they clear when the step or the project changes; a late call from a screen that
// has already gone is ignored rather than written over the new screen's.

interface Slots { screenKey: string; statusLine: string | null; title: string | null }

export interface TopBarSlots {
  statusLine: string | null;
  setStatusLine: (text: string | null) => void;
  title: string | null;
  setScreenTitle: (text: string | null) => void;
}

/** Holds the status line and title for the screen named by screenKey, empty again whenever the key changes. */
export function useTopBarSlots(screenKey: string): TopBarSlots {
  const [slots, setSlots] = useState<Slots>(() => emptySlots(screenKey));
  // A new screen starts empty. React's pattern for resetting state when a value changes: set it while rendering.
  if (slots.screenKey !== screenKey) setSlots(emptySlots(screenKey));
  const shown = slots.screenKey === screenKey ? slots : emptySlots(screenKey);

  const setStatusLine = useCallback(
    (statusLine: string | null) => setSlots((previous) => (previous.screenKey === screenKey ? { ...previous, statusLine } : previous)),
    [screenKey],
  );
  const setScreenTitle = useCallback(
    (title: string | null) => setSlots((previous) => (previous.screenKey === screenKey ? { ...previous, title } : previous)),
    [screenKey],
  );
  return { statusLine: shown.statusLine, setStatusLine, title: shown.title, setScreenTitle };
}

/** Starts a screen with no status line or title of its own. */
function emptySlots(screenKey: string): Slots {
  return { screenKey, statusLine: null, title: null };
}
