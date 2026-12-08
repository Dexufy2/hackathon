import { useId, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Search, X } from 'lucide-react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { homeWords, shellWords } from '@constants/copy';
import { PolicyTable } from './HomeScreen';
import { NewCheckButton } from './NewCheckButton';
import { filterPolicyChecks, policiesByModified } from './policyCheckSearch';
import type { TestListStatus, TestRow } from './useTestList';

// The Dashboard's "Saved policy checks" table: a search above it that filters live by name, step or status, then one
// row per saved policy check with its current step, an honest status line, the day it was made, and Continue. Below
// 768px each row stacks into a short block, so the page never scrolls sideways. Loading, failed, empty and no-match
// states each say what to do next.

interface TestListProps {
  status: TestListStatus;
  tests: TestRow[];
  onRetry: () => void;
}

/** Shows the saved policy checks with their search, or the list's loading, empty or failed state. */
export function TestList({ status, tests, onRetry }: TestListProps) {
  const [query, setQuery] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const shown = policiesByModified(filterPolicyChecks(tests, query));
  const searching = query.trim() !== '';
  const canSearch = status === 'ready' && tests.length > 0;

  const clear = () => {
    setQuery('');
    searchInput.current?.focus();
  };

  return (
    <div className="flex flex-col gap-4 md:px-3">
      <Link to="/" className="inline-flex items-center gap-2 self-start text-sm font-semibold text-signboard hover:underline">
        <ArrowLeft aria-hidden="true" className="size-4" /> Back to workspace
      </Link>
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
    </div>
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
  return <PolicyTable rows={shown} onDeleted={onRetry} />;
}
