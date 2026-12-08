import { useId, useRef, useState, type ReactNode } from 'react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { issuesWords, routeErrorWords, stepNames } from '@constants/copy';
import type { ListedIssue } from '@domain/issues';
import { BatchFixPanel } from './BatchFixPanel';
import { FixRoundBar } from './FixRoundBar';
import { IssueRow } from './IssueRow';
import { IssueTriageBar } from './IssueTriageBar';
import { NO_FILTERS, inView, isFiltering, matchesFilters, type IssueFilters } from './issueFilterRules';
import { reachOf } from './issueProjectFacts';
import { issuesUiWords } from './issuesCopy';
import { useContentReveal } from './useIssuesMotion';

// The Issues screen (step 4, "Policy issues"): the triage bar (Open, Fixed and All, then severity and type) above a
// Master-Detail workspace (the sticky scrollable issue queue beside the open issue), and the step's next step in the
// bar pinned to the foot of the window, as on every step: the batch fix before the fix round, or, once the round has
// been retested, what it did and the way on to Results and the Report. The open issue always belongs to the list's
// view: changing the view or a filter opens the first issue the list then shows. Handles locked, loading, error and
// zero-issues states cleanly.

const WORKSPACE_GRID =
  'grid grid-cols-1 items-start gap-gutter split:grid-cols-[clamp(288px,28vw,360px)_minmax(0,1fr)]';
const STICKY_LIST =
  'max-h-[340px] split:sticky split:top-[calc(var(--spacing-topbar)+1.5rem)] split:max-h-[calc(100dvh-var(--spacing-topbar)-3rem-5.5rem)]';

/** What the fix round did, for the bar that replaces the batch fix once it has been retested. */
export interface FixRoundDone {
  /** The retested version. */
  version: number;
  onOpenResults: () => void;
  onOpenReport: () => void;
}

export interface IssuesScreenProps {
  /** The project's issues, most severe first; undefined while they load. */
  issues?: ListedIssue[];
  /** Why the issues couldn't load; shown in place of the list. */
  error?: string;
  /** True before any test has run: the step's Locked state. */
  locked?: boolean;
  /** The locked state's way on, to the step whose work unlocks this one. */
  unlockAction?: ReactNode;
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
  /** Opens Refine to draft amendments for these issues; left out, the batch fix bar is hidden. */
  onFix?: (issueIds: string[]) => void;
  /** Given once the fix round has been retested: the bar then says so and leads on. */
  fixRound?: FixRoundDone;
  /** Opens an issue, when a new view or filter hides the one that is open. */
  onOpenIssue?: (issueId: string) => void;
}

/** Lays out the Issues screen: triage bar, master-detail workspace and pinned action bar, or a single state. */
export function IssuesScreen(props: IssuesScreenProps) {
  const { issues, error, locked = false, unlockAction, selectedId, citizensInTest, children, onOpenUntested, onReload, onFix, fixRound, onOpenIssue } = props;
  const [filters, setFilters] = useState<IssueFilters>(NO_FILTERS);

  if (locked) return <WholeScreen title={issuesWords.locked} action={unlockAction} />;
  if (error) {
    const reload = onReload && <Button variant="outline" onClick={onReload}>{routeErrorWords.reload}</Button>;
    return <WholeScreen title={issuesWords.loadFailed} action={reload} />;
  }
  if (issues?.length === 0) {
    const open = onOpenUntested && <Button variant="outline" onClick={onOpenUntested}>{issuesWords.openUntested}</Button>;
    return <WholeScreen title={issuesWords.empty} action={open} />;
  }

  const shown = issues?.filter((issue) => matchesFilters(issue, filters));
  const nothingShown = shown !== undefined && shown.length === 0;

  /** Changes the view or a filter; when the open issue leaves the list, the first issue left in it opens instead. */
  const changeFilters = (next: IssueFilters) => {
    setFilters(next);
    const nextShown = issues?.filter((issue) => matchesFilters(issue, next)) ?? [];
    const [first] = nextShown;
    if (first && !nextShown.some((issue) => issue.id === selectedId)) onOpenIssue?.(first.id);
  };

  return (
    <div className="flex min-w-0 flex-col gap-gutter">
      {issues && <IssueTriageBar issues={issues} filters={filters} onChange={changeFilters} />}
      <div className={WORKSPACE_GRID}>
        <IssueQueue
          issues={issues}
          filters={filters}
          selectedId={selectedId}
          citizensInTest={citizensInTest}
        />
        {/* Hidden, never unmounted, while the filters leave nothing to open, so drafts and choices survive. */}
        <div className="min-w-0" hidden={nothingShown}>
          {children}
        </div>
      </div>
      {issues && fixRound && <FixRoundBar issues={issues} {...fixRound} />}
      {issues && !fixRound && onFix && <BatchFixPanel issues={issues} onFix={onFix} />}
    </div>
  );
}

/** One full-width panel holding a single screen state: locked, failed or no issues. */
function WholeScreen({ title, action }: { title: string; action?: ReactNode }) {
  const headingId = useId();
  return (
    <Pane
      aria-labelledby={headingId}
      header={<h2 id={headingId} className="text-title text-ink">{stepNames.issues}</h2>}
    >
      <EmptyState title={title} action={action} />
    </Pane>
  );
}

interface IssueQueueProps {
  issues?: ListedIssue[];
  filters: IssueFilters;
  selectedId?: string;
  citizensInTest?: ReadonlySet<string>;
}

/** Sticky scrollable left-hand triage queue showing the view's issues, narrowed by the filters. */
function IssueQueue({ issues, filters, selectedId, citizensInTest }: IssueQueueProps) {
  const headingId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const shown = issues?.filter((issue) => matchesFilters(issue, filters)) ?? [];
  const total = issues?.filter((issue) => inView(issue, filters.view)).length ?? 0;
  const filterKey = `${filters.view}:${filters.severity}:${filters.type}`;

  useContentReveal(listRef, filterKey);

  let empty: string | undefined;
  if (issues && shown.length === 0) {
    empty = total > 0 && isFiltering(filters) ? issuesUiWords.noMatch(total, filters.view) : issuesUiWords.emptyView(filters.view);
  }

  return (
    <Pane
      scrollable
      aria-labelledby={headingId}
      className={STICKY_LIST}
      bodyClassName="p-0"
      header={
        <div className="flex items-baseline justify-between gap-2">
          <h2 id={headingId} className="text-title text-ink">
            {issues ? issuesUiWords.listCount(shown.length, total, filters.view) : stepNames.issues}
          </h2>
        </div>
      }
    >
      {!issues && <LoadingRows rows={4} className="p-4" />}
      {empty && <EmptyState title={empty} className="px-4" />}
      {shown.length > 0 && (
        <ul ref={listRef} aria-labelledby={headingId}>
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
