import type { ReactNode } from 'react';
import { OctagonAlert } from 'lucide-react';

// One line saying what went wrong, in the blocked colour with the stop sign, such as the API's own refusal.

interface ProblemLineProps {
  children: ReactNode;
  /** Announce it as it appears; leave off where a live region around it already does. */
  live?: boolean;
  className?: string;
}

/** Shows a problem as one line with the stop sign. */
export function ProblemLine({ children, live = false, className }: ProblemLineProps) {
  return (
    <p role={live ? 'status' : undefined} className={['flex items-start gap-2 text-table font-semibold text-blocked', className].filter(Boolean).join(' ')}>
      <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
