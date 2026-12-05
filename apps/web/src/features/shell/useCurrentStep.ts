import { useMatches } from 'react-router';
import { stepOrder, type StepKey } from '@constants/copy';

// Which step the URL is on. Each step route carries handle: { step } (navigation/routes.tsx); the project's own
// index route has none, so it counts as Prepare while it redirects.

/** Reads the current step from the deepest matched route's handle, or Prepare when no route names one. */
export function useCurrentStep(): StepKey {
  const steps = useMatches().map((match) => (match.handle as { step?: unknown } | undefined)?.step);
  return steps.findLast(isStepKey) ?? 'prepare';
}

/** Says whether a value is one of the seven step keys. */
function isStepKey(value: unknown): value is StepKey {
  return stepOrder.includes(value as StepKey);
}
