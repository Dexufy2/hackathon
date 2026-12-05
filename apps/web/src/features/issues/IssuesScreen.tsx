import { useId, useState, type ReactNode } from 'react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { issuesWords, routeErrorWords, stepNames } from '@constants/copy';
import type { ListedIssue } from '@domain/issues';
import { IssueFilters } from './IssueFilters';
import { IssueRow } from './IssueRow';
import { NO_FILTERS, matchesFilters } from './issueFilterRules';
import { reachOf } from './issueProjectFacts';

// The Issues screen: the filterable issue list beside the open issue. It is presentational: the route hands it the
// issues and draws the open issue's two panels (the detail and Who this affects) as its children, in the wide column.
// It has a state for each moment: locked before any test, loading, failed, no issues at all, and the list.

const GRID = 'grid h-full min-h-0 grid-cols-[var(--issue-list-width)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-gutter';

export interface IssuesScreenProps {
  /** The project's issues, most severe first; undefined while they load. */
  issues?: ListedIssue[];
  /** Why the issues couldn't load; shown in place of the list. */
  error?: string;
  /** True before any test has run: the step's Locked state. */
  locked?: boolean;
  /** The open issue's ID, marked in the list. */
  selectedId?: string;
  /** The IDs of the test citizens in the current test; given, each row counts only these, as Who this affects does. */
  citizensInTest?: ReadonlySet<string>;
  /** The open issue's panels, drawn in the wide column beside the list. */
  children?: ReactNode;
  /** Opens the report at What we did not test, from the empty state. */
  onOpenUntested?: () => void;
  /** Reloads the page after the issues failed to load. */
  onReload?: () => void;
}

/** Lays out the Issues screen: the list beside the open issue, or the one state that stands in for both. */
export function IssuesScreen(props: IssuesScreenProps) {
  const { issues, error, locked = false, selectedId, citizensInTest, children, onOpenUntested, onReload } = props;
  if (locked) return <WholeScreen title={issuesWords.locked} />;
  if (error) {
    const reload = onReload && <Button variant="outline" onClick={onReload}>{routeErrorWords.reload}</Button>;
    return <WholeScreen title={issuesWords.loadFailed} action={reload} />;
  }
  if (issues?.length === 0) {
    const open = onOpenUntested && <Button variant="outline" onClick={onOpenUntested}>{issuesWords.openUntested}</Button>;
    return <WholeScreen title={issuesWords.empty} action={open} />;
  }
  return (
    <div className={GRID}>
      <IssueList issues={issues} selectedId={selectedId} citizensInTest={citizensInTest} />
      {children}
    </div>
  );
}

/** One panel across the list and detail columns, holding a single state: locked, failed or no issues. */
function WholeScreen({ title, action }: { title: string; action?: ReactNode }) {
  const headingId = useId();
  return (
    <div className={GRID}>
      <Pane
        aria-labelledby={headingId}
        className="col-span-2"
        header={<h2 id={headingId} className="text-title text-ink">{stepNames.issues}</h2>}
      >
        <EmptyState title={title} action={action} />
      </Pane>
    </div>
  );
}

type IssueListProps = Pick<IssuesScreenProps, 'issues' | 'selectedId' | 'citizensInTest'>;

/** The issue list panel: its count and filters pinned on top, the rows scrolling below; still rows while loading. */
function IssueList({ issues, selectedId, citizensInTest }: IssueListProps) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const headingId = useId();
  const shown = issues?.filter((issue) => matchesFilters(issue, filters)) ?? [];
  const total = issues?.length ?? 0;
  return (
    <Pane
      aria-labelledby={headingId}
      bodyClassName="p-0"
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">
            {issues ? issuesWords.listCount(shown.length, total) : stepNames.issues}
          </h2>
          <div className="mt-2">
            <IssueFilters filters={filters} onChange={setFilters} />
          </div>
        </>
      }
    >
      {!issues && <LoadingRows rows={4} className="p-3" />}
      {issues && shown.length === 0 && <EmptyState title={issuesWords.noMatch(total)} className="px-3.5" />}
      {shown.length > 0 && (
        <ul aria-labelledby={headingId}>
          {shown.map((issue) => (
            <IssueRow
              key={issue.id}
              issue={issue}
              reach={reachOf(issue, citizensInTest)}
              selected={issue.id === selectedId}
            />
          ))}
        </ul>
      )}
    </Pane>
  );
}
