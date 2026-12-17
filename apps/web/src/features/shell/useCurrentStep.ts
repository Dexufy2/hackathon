import { useMatches } from 'react-router';
import { railStepOrder, type RailStepKey } from '@constants/copy';

// Which step the URL is on. Each step route carries handle: { step } (navigation/routes.tsx); the project's own
// index route has none, so it counts as Prepare while it redirects.

/** Reads the current rail stop from the deepest matched route's handle, or Prepare when no route names one. */
export function useCurrentStep(): RailStepKey {
  const steps = useMatches().map((match) => (match.handle as { step?: unknown } | undefined)?.step);
  return steps.findLast(isStepKey) ?? 'prepare';
}

/** Says whether a value is one of the rail's stops: the seven steps or Explore. */
function isStepKey(value: unknown): value is RailStepKey {
  return railStepOrder.includes(value as RailStepKey);
}
