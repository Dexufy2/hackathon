import { useState } from 'react';
import type { RunPhase } from './runView';

// Tracks when a live test run transitions from running to done while the officer is watching it on the Test screen,
// surfacing a completion preview banner so the officer can review results first and open Issues when ready.

export interface CompletionBannerState {
  /** True while the completion banner should show after a live test finishes. */
  active: boolean;
  /** Dismisses the banner so the officer can keep inspecting the Test screen cleanly. */
  cancel: () => void;
  /** Navigates to Issues when the officer is ready. */
  openNow: () => void;
}

/** Shows a completion banner when a watched live test finishes without automatically leaving the Test screen. */
export function useAutoRouteToIssues(phase: RunPhase, onSeeIssues?: () => void): CompletionBannerState {
  const [prevPhase, setPrevPhase] = useState<RunPhase>(phase);
  const [armed, setArmed] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (prevPhase !== phase) {
    setPrevPhase(phase);
    if (prevPhase === 'running' && phase === 'done') {
      setArmed(true);
      setDismissed(false);
    } else if (phase !== 'done') {
      setArmed(false);
      setDismissed(false);
    }
  }

  const active = armed && !dismissed && phase === 'done' && Boolean(onSeeIssues);

  const cancel = () => setDismissed(true);
  const openNow = () => {
    setDismissed(true);
    onSeeIssues?.();
  };

  return { active, cancel, openNow };
}
