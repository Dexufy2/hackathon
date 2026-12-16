import { ChevronLeft, ChevronRight } from 'lucide-react';
import { pagerWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';

// The pager under a long list: "1–8 of 23" on the left, then Previous, the page numbers and Next. Long runs of pages
// fold to the first, the last and the ones around the current page. Hidden when everything fits on one page.

interface PagerProps {
  page: number;
  pageCount: number;
  first: number;
  last: number;
  total: number;
  onPage: (page: number) => void;
  /** What is being paged, for the navigation's name, such as "Issues". */
  label: string;
  className?: string;
}

const STEP =
  'inline-flex size-8 cursor-pointer items-center justify-center rounded-control text-meta font-semibold tabular-nums transition-colors disabled:cursor-default disabled:opacity-40';

/** Shows where the reader is in a paged list and moves between its pages. */
export function Pager({ page, pageCount, first, last, total, onPage, label, className }: PagerProps) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label={pagerWords.label(label)} className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2', className)}>
      <p className={cn(figureTextClass, 'text-meta text-ink-muted')}>{pagerWords.range(first, last, total)}</p>
      <ul className="flex items-center gap-0.5">
        <li>
          <button type="button" className={cn(STEP, 'text-ink hover:bg-panel-hover')} aria-label={pagerWords.previous} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
        </li>
        {pagesAround(page, pageCount).map((entry, index) =>
          entry === 'gap' ? (
            <li key={`gap-${index}`} aria-hidden="true" className="px-1 text-meta text-ink-muted">…</li>
          ) : (
            <li key={entry}>
              <button
                type="button"
                aria-label={pagerWords.page(entry)}
                aria-current={entry === page ? 'page' : undefined}
                onClick={() => onPage(entry)}
                className={cn(STEP, figureTextClass, entry === page ? 'bg-signboard text-panel' : 'text-ink hover:bg-panel-hover')}
              >
                {entry}
              </button>
            </li>
          ),
        )}
        <li>
          <button type="button" className={cn(STEP, 'text-ink hover:bg-panel-hover')} aria-label={pagerWords.next} disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </li>
      </ul>
    </nav>
  );
}

/** The page numbers to show: all of them up to seven, else the first, the last and the ones beside the current. */
function pagesAround(page: number, pageCount: number): (number | 'gap')[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const near = [1, page - 1, page, page + 1, pageCount].filter((n) => n >= 1 && n <= pageCount);
  const sorted = [...new Set(near)].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((n, index) => {
    const before = sorted[index - 1];
    if (before !== undefined && n - before > 1) out.push('gap');
    out.push(n);
  });
  return out;
}
