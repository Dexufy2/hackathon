import { useId, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { ChevronRight, FileText, Search, X } from 'lucide-react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { homeWords, shellWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { NewCheckButton } from './NewCheckButton';
import { stepBadgeText } from './policyCheckFacts';
import { filterPolicyChecks } from './policyCheckSearch';
import type { TestListStatus, TestRow } from './useTestList';
import { readableName } from '@utils/readableName';

// The Dashboard's "Saved policy checks" table: a search above it that filters live by name, step or status, then one
// row per saved policy check with its current step, an honest status line, the day it was made, and Continue. Below
// 768px each row stacks into a short block, so the page never scrolls sideways. Loading, failed, empty and no-match
// states each say what to do next.

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

interface TestListProps {
  status: TestListStatus;
  tests: TestRow[];
  onRetry: () => void;
}

/** Shows the saved policy checks with their search, or the list's loading, empty or failed state. */
export function TestList({ status, tests, onRetry }: TestListProps) {
  const [query, setQuery] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const shown = filterPolicyChecks(tests, query);
  const searching = query.trim() !== '';
  const canSearch = status === 'ready' && tests.length > 0;

  const clear = () => {
    setQuery('');
    searchInput.current?.focus();
  };

  return (
    <Pane
      aria-labelledby="home-tests"
      header={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <h2 id="home-tests" className="text-title text-ink">{homeWords.yourTests}</h2>
            {status === 'ready' && (
              <p aria-live="polite" className="mt-0.5 text-meta text-ink-muted tabular-nums">
                {searching ? homeWords.showing(shown.length, tests.length) : homeWords.testCount(tests.length)}
              </p>
            )}
          </div>
          {canSearch && <SearchField inputRef={searchInput} query={query} onChange={setQuery} onClear={clear} />}
        </div>
      }
      bodyClassName="p-0 design:px-0"
    >
      <ListBody status={status} tests={tests} shown={shown} query={query.trim()} onRetry={onRetry} onClear={clear} />
    </Pane>
  );
}

interface SearchFieldProps {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onChange: (query: string) => void;
  onClear: () => void;
}

/** The table's search box: a labelled input with a clear button once something is typed; Escape clears it too. */
function SearchField({ inputRef, query, onChange, onClear }: SearchFieldProps) {
  const id = useId();
  return (
    <div className="relative w-full sm:w-80 sm:shrink-0">
      <label htmlFor={id} className="sr-only">{homeWords.searchLabel}</label>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" strokeWidth={2.25} />
      <input
        ref={inputRef}
        id={id}
        type="search"
        value={query}
        autoComplete="off"
        spellCheck={false}
        placeholder={homeWords.searchPlaceholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && query) {
            event.preventDefault();
            onClear();
          }
        }}
        className="h-10 w-full rounded-control border border-control bg-panel pr-10 pl-9 text-table text-ink placeholder:text-ink-muted [&::-webkit-search-cancel-button]:hidden"
      />
      {query && (
        <button
          type="button"
          onClick={onClear}
          aria-label={homeWords.clearSearch}
          className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-control text-ink-muted transition-colors hover:bg-panel-hover hover:text-ink"
        >
          <X aria-hidden="true" className="size-4" strokeWidth={2.25} />
        </button>
      )}
    </div>
  );
}

interface ListBodyProps {
  status: TestListStatus;
  tests: TestRow[];
  shown: TestRow[];
  query: string;
  onRetry: () => void;
  onClear: () => void;
}

/** Picks what the table body shows for its state. */
function ListBody({ status, tests, shown, query, onRetry, onClear }: ListBodyProps) {
  if (status === 'loading') return <LoadingRows rows={4} className="p-5 design:px-6" />;
  if (status === 'failed') {
    return (
      <EmptyState
        title={homeWords.listFailed}
        action={<Button variant="outline" onClick={onRetry}>{shellWords.tryAgain}</Button>}
      />
    );
  }
  if (tests.length === 0) {
    return <EmptyState title={homeWords.emptyTitle} body={homeWords.emptyBody} action={<NewCheckButton />} className="design:px-6" />;
  }
  if (shown.length === 0) {
    return (
      <EmptyState
        title={homeWords.noMatchTitle(query)}
        body={homeWords.noMatchBody}
        action={<Button variant="outline" onClick={onClear}>{homeWords.clearSearch}</Button>}
        className="design:px-6"
      />
    );
  }
  return <ChecksTable rows={shown} />;
}

const HEAD_CELL = 'px-4 py-3 text-left text-meta font-semibold text-ink-muted first:pl-5 last:pr-5 design:first:pl-6 design:last:pr-6';
const CELL = 'align-middle max-md:p-0 md:px-4 md:py-4 md:first:pl-5 md:last:pr-5 design:first:pl-6 design:last:pr-6';

/** The table itself: a header row, then one row per policy check; stacked blocks below 768px. */
function ChecksTable({ rows }: { rows: TestRow[] }) {
  return (
    <table className="w-full border-collapse text-table max-md:block">
      <thead className="border-b border-hairline bg-subtle max-md:sr-only">
        <tr>
          <th scope="col" className={HEAD_CELL}>{homeWords.columns.name}</th>
          <th scope="col" className={HEAD_CELL}>{homeWords.columns.step}</th>
          <th scope="col" className={HEAD_CELL}>{homeWords.columns.status}</th>
          <th scope="col" className={HEAD_CELL}>{homeWords.columns.created}</th>
          <th scope="col" className={cn(HEAD_CELL, 'text-right')}><span className="sr-only">{homeWords.columns.action}</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-hairline max-md:block">
        {rows.map((row) => <CheckRow key={row.id} row={row} />)}
      </tbody>
    </table>
  );
}

/** One saved policy check: its name and file, current step, status, creation day and Continue. */
function CheckRow({ row }: { row: TestRow }) {
  const href = `/projects/${encodeURIComponent(row.id)}`;
  return (
    <tr className="transition-colors hover:bg-panel-hover max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-2 max-md:px-4 max-md:py-4">
      <td className={cn(CELL, 'max-md:basis-full md:w-[38%]')}>
        <Link to={href} className="block text-body font-semibold text-pretty break-words text-ink no-underline hover:text-signboard hover:underline hover:underline-offset-3">
          {readableName(row.name)}
        </Link>
        {row.facts?.pdfName && (
          <span className="mt-1 flex min-w-0 items-center gap-1.5 text-meta text-ink-muted">
            <FileText aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.25} />
            <span className="truncate" title={row.facts.pdfName}>{row.facts.pdfName}</span>
          </span>
        )}
      </td>
      <td className={cn(CELL, 'md:whitespace-nowrap')}>
        <StepBadge row={row} />
      </td>
      <td className={cn(CELL, 'text-ink')}>
        <StatusText row={row} />
      </td>
      <td className={cn(CELL, 'text-ink-muted max-md:basis-full md:whitespace-nowrap')}>
        <span className="md:sr-only">{`${homeWords.createdOn} `}</span>
        <time dateTime={row.createdAt} className="tabular-nums">{readableDay(row.createdAt)}</time>
      </td>
      <td className={cn(CELL, 'max-md:basis-full md:text-right')}>
        <Button asChild variant="outline" size="sm" className="no-underline">
          <Link to={href} aria-label={homeWords.continueNamed(row.name)}>
            {homeWords.continue}
            <ChevronRight aria-hidden="true" data-icon="inline-end" strokeWidth={2.25} />
          </Link>
        </Button>
      </td>
    </tr>
  );
}

/** The current step as a badge, "Step 4 · Issues"; a quiet bar while the project opens, a dash if it can't. */
function StepBadge({ row }: { row: TestRow }) {
  if (row.detail === 'loading') {
    return (
      <span className="inline-flex items-center">
        <span aria-hidden="true" className="civic-shimmer block h-6 w-28 rounded-tag" />
        <span className="sr-only">{homeWords.stepPending}</span>
      </span>
    );
  }
  if (!row.facts) return <span className="text-ink-muted">{'\u2013'}</span>;
  return (
    <span className="inline-flex items-center rounded-tag border border-hairline bg-subtle px-2 py-0.5 text-meta font-semibold whitespace-nowrap text-ink">
      <span className="sr-only">{`${homeWords.columns.step}: `}</span>
      <span className="tabular-nums">{stepBadgeText(row.facts.step)}</span>
    </span>
  );
}

/** The status line with a small dot of its tone: amber while issues are open, green once the work is settled. */
function StatusText({ row }: { row: TestRow }) {
  if (row.detail === 'loading') return <span aria-hidden="true" className="civic-shimmer block h-4 w-32 rounded-tag" />;
  if (!row.facts) return <span className="text-ink-muted">{homeWords.status.unknown}</span>;
  const { tone, status } = row.facts;
  return (
    <span className="inline-flex items-center gap-2 tabular-nums">
      <span
        aria-hidden="true"
        className={cn('size-2 shrink-0 rounded-full', tone === 'attention' ? 'bg-side-effect' : tone === 'settled' ? 'bg-can' : 'bg-control')}
      />
      {status}
    </span>
  );
}

/** Writes an ISO time as a day, such as "6 Dec 2026"; an unreadable time shows as it is. */
function readableDay(at: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? at : DAY.format(date);
}
