import { loadingWords } from '@constants/copy';
import { cn } from '@utils/cn';

// The loading state of a list or panel: still grey rows where the content will be, never a spinner and never a pulse.
// Screen readers hear "Loading" once.

export interface LoadingRowsProps {
  /** How many rows to draw; 3 by default. */
  rows?: number;
  className?: string;
}

/** Draws still grey placeholder rows and tells screen readers the content is loading. */
export function LoadingRows({ rows = 3, className }: LoadingRowsProps) {
  return (
    <div role="status" className={cn('grid gap-2', className)}>
      <span className="sr-only">{loadingWords.loading}</span>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} data-slot="loading-row" aria-hidden="true" className="block h-11 rounded-control bg-disabled" />
      ))}
    </div>
  );
}
