import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { homeWords, shellWords, stepNames } from '@constants/copy';
import type { TestListStatus, TestRow } from './useTestList';

// Home's "Your tests" panel: the count in its header, then one 56 px row per past test with its name, the day it was
// made and the step it is at. A row opens the project, which goes to that step. Only the list scrolls.

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

interface TestListProps {
  status: TestListStatus;
  tests: TestRow[];
  onRetry: () => void;
}

/** Shows the past tests, or their loading, empty or failed state. */
export function TestList({ status, tests, onRetry }: TestListProps) {
  return (
    <Pane
      aria-labelledby="home-tests"
      header={
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="home-tests" className="text-title text-ink">{homeWords.yourTests}</h2>
          {status === 'ready' && <span className="text-meta text-ink-muted">{homeWords.testCount(tests.length)}</span>}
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
  if (status === 'loading') return <LoadingRows className="p-4" />;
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
    <ul>
      {tests.map((test) => (
        <li key={test.id} className="border-b border-hairline last:border-b-0">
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
      className="flex h-14 flex-col justify-center px-4 text-ink no-underline -outline-offset-2 hover:bg-panel-hover"
    >
      <span className="truncate text-table font-semibold">{test.name}</span>
      <span className="flex items-center gap-1.5 text-meta text-ink-muted">
        <time dateTime={test.createdAt}>{readableDay(test.createdAt)}</time>
        {test.step && (
          <>
            <span aria-hidden="true">·</span>
            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="sr-only">{`${homeWords.currentStep}: `}</span>
            {stepNames[test.step]}
          </>
        )}
      </span>
    </Link>
  );
}

/** Writes an ISO time as a day, such as "6 Dec 2026"; an unreadable time shows as it is. */
function readableDay(at: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? at : DAY.format(date);
}
