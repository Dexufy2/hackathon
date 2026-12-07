import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { homeWords, shellWords, stepNames } from '@constants/copy';
import type { TestListStatus, TestRow } from './useTestList';

// Home's "Your policy checks" panel: the count in its header, then comfortable full-bleed rows showing each check's name,
// creation day, and current step badge. A row opens the project at that step. Grows naturally with the page.

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

interface TestListProps {
  status: TestListStatus;
  tests: TestRow[];
  onRetry: () => void;
}

/** Shows the saved policy checks, or their loading, empty or failed state. */
export function TestList({ status, tests, onRetry }: TestListProps) {
  return (
    <Pane
      aria-labelledby="home-tests"
      header={
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="home-tests" className="text-title text-ink">{homeWords.yourTests}</h2>
          {status === 'ready' && <span className="text-meta tabular-nums text-ink-muted">{homeWords.testCount(tests.length)}</span>}
        </div>
      }
      bodyClassName="p-0"
    >
      <ListBody status={status} tests={tests} onRetry={onRetry} />
    </Pane>
  );
}

/** Picks what the list body shows for its state. */
function ListBody({ status, tests, onRetry }: TestListProps) {
  if (status === 'loading') return <LoadingRows className="p-5" />;
  if (status === 'failed') {
    return (
      <EmptyState
        title={homeWords.listFailed}
        action={
          <Button variant="outline" onClick={onRetry}>
            {shellWords.tryAgain}
          </Button>
        }
      />
    );
  }
  if (tests.length === 0) return <EmptyState title={homeWords.empty} />;
  return (
    <ul className="divide-y divide-hairline">
      {tests.map((test) => (
        <li key={test.id}>
          <TestLink test={test} />
        </li>
      ))}
    </ul>
  );
}

/** Draws one past test as a link: its name, then the day it was made and its current step. */
function TestLink({ test }: { test: TestRow }) {
  return (
    <Link
      to={`/projects/${encodeURIComponent(test.id)}`}
      className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-5 py-3.5 text-ink no-underline -outline-offset-2 transition-colors hover:bg-panel-hover design:px-6"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-semibold text-ink">{test.name}</span>
        <time dateTime={test.createdAt} className="mt-0.5 block text-meta text-ink-muted">
          {readableDay(test.createdAt)}
        </time>
      </span>
      {test.step && (
        <span className="inline-flex flex-none items-center gap-1 rounded-tag border border-hairline bg-subtle px-2.5 py-1 text-meta font-semibold text-ink">
          <span className="sr-only">{`${homeWords.currentStep}: `}</span>
          {stepNames[test.step]}
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-ink-muted" />
        </span>
      )}
    </Link>
  );
}

/** Writes an ISO time as a day, such as "6 Dec 2026"; an unreadable time shows as it is. */
function readableDay(at: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? at : DAY.format(date);
}
