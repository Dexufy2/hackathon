import { loadingWords } from '@constants/copy';
import { cn } from '@utils/cn';

// The loading state of a list or panel: calm shimmer placeholder rows that respect prefers-reduced-motion.
// Screen readers hear "Loading" once.

export interface LoadingRowsProps {
  /** How many rows to draw; 3 by default. */
  rows?: number;
  className?: string;
}

const ROW_WIDTHS = ['w-full', 'w-11/12', 'w-4/5', 'w-full', 'w-5/6'] as const;

/** Draws smooth shimmer placeholder rows and tells screen readers the content is loading. */
export function LoadingRows({ rows = 3, className }: LoadingRowsProps) {
  return (
    <div role="status" className={cn('grid gap-2.5', className)}>
      <span className="sr-only">{loadingWords.loading}</span>
      {Array.from({ length: rows }, (_, index) => (
        <span
          key={index}
          data-slot="loading-row"
          aria-hidden="true"
          className={cn('civic-shimmer block h-11 rounded-control', ROW_WIDTHS[index % ROW_WIDTHS.length])}
        />
      ))}
    </div>
  );
}
