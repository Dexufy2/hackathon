import { useCallback, useState } from 'react';
import type { RunCostPill } from '@components/AppShell/AppShell';

// The parts of the top bar a screen sets for itself: its one-line status, the current job's cost and, for Step 3, its
// title. All belong
// to one screen of one project, so they clear when the step or the project changes; a late call from a screen that
// has already gone is ignored rather than written over the new screen's.

interface Slots { screenKey: string; statusLine: string | null; runCost: RunCostPill | null; title: string | null }

export interface TopBarSlots {
  statusLine: string | null;
  runCost: RunCostPill | null;
  setStatusLine: (text: string | null) => void;
  setRunCostUsd: (usd: number | null, label?: string) => void;
  title: string | null;
  setScreenTitle: (text: string | null) => void;
}

/** Holds the status line and run cost for the screen named by screenKey, empty again whenever the key changes. */
export function useTopBarSlots(screenKey: string): TopBarSlots {
  const [slots, setSlots] = useState<Slots>(() => emptySlots(screenKey));
  // A new screen starts empty. React's pattern for resetting state when a value changes: set it while rendering.
  if (slots.screenKey !== screenKey) setSlots(emptySlots(screenKey));
  const shown = slots.screenKey === screenKey ? slots : emptySlots(screenKey);

  const setStatusLine = useCallback(
    (statusLine: string | null) => setSlots((previous) => (previous.screenKey === screenKey ? { ...previous, statusLine } : previous)),
    [screenKey],
  );
  const setRunCostUsd = useCallback(
    (usd: number | null, label?: string) => setSlots((previous) => (previous.screenKey === screenKey ? { ...previous, runCost: runCostOf(usd, label) } : previous)),
    [screenKey],
  );
  const setScreenTitle = useCallback(
    (title: string | null) => setSlots((previous) => (previous.screenKey === screenKey ? { ...previous, title } : previous)),
    [screenKey],
  );
  return { statusLine: shown.statusLine, runCost: shown.runCost, setStatusLine, setRunCostUsd, title: shown.title, setScreenTitle };
}

/** Starts a screen with no status line, run cost or title of its own. */
function emptySlots(screenKey: string): Slots {
  return { screenKey, statusLine: null, runCost: null, title: null };
}

/** Turns a cost and an optional label into the pill's figures; null hides the pill. */
function runCostOf(usd: number | null, label: string | undefined): RunCostPill | null {
  if (usd === null) return null;
  return label === undefined ? { usd } : { usd, label };
}
