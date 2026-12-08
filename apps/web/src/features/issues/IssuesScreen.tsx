import { useId, useRef, useState, type ReactNode } from 'react';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { issuesWords, routeErrorWords, stepNames } from '@constants/copy';
import type { ListedIssue } from '@domain/issues';
import { BatchFixPanel } from './BatchFixPanel';
import { initialSelection, isOpenIssue } from './batchSelection';
import { IssueRow } from './IssueRow';
import { IssueTriageBar } from './IssueTriageBar';
import { NO_FILTERS, matchesFilters, type IssueFilters } from './issueFilterRules';
import { reachOf } from './issueProjectFacts';
import { useContentReveal } from './useIssuesMotion';

// The Issues screen (step 4, "Policy issues"): the batch fix panel first (click 1 of the remediation loop: the open
// counts and "Fix all critical issues"), then the triage & quick-filter bar above a fluid Master-Detail workspace (sticky
// scrollable Issue Queue, with a checkbox on each open issue, beside the open issue's investigative flow). Handles
// locked, loading, error, and zero-issues states cleanly.

const WORKSPACE_GRID =
  'grid grid-cols-1 items-start gap-gutter split:grid-cols-[clamp(288px,28vw,360px)_minmax(0,1fr)]';
const STICKY_LIST =
  'max-h-[340px] split:sticky split:top-[calc(var(--spacing-topbar)+1.5rem)] split:max-h-[calc(100dvh-var(--spacing-topbar)-3rem)]';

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
  /** Opens Refine to draft amendments for these issues; left out, the batch fix panel is hidden. */
  onFix?: (issueIds: string[]) => void;
  /** The issues to start selected, such as the ones Results left open; left out, the open critical issues. */
  preselect?: readonly string[];
}

/** Lays out the Issues screen: top triage bar + master-detail workspace, or a single whole-screen state. */
export function IssuesScreen(props: IssuesScreenProps) {
  const { issues, error, locked = false, selectedId, citizensInTest, children, onOpenUntested, onReload, onFix, preselect } = props;
  const [filters, setFilters] = useState<IssueFilters>(NO_FILTERS);
  // Undefined until the officer changes it, so the default follows the issues once they arrive.
  const [picked, setPicked] = useState<ReadonlySet<string>>();
  const selection = picked ?? (issues ? initialSelection(issues, preselect) : new Set<string>());
  const toggle = (issueId: string) => {
    const next = new Set(selection);
    if (next.has(issueId)) next.delete(issueId);
    else next.add(issueId);
    setPicked(next);
  };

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
    <div className="flex min-w-0 flex-col gap-gutter">
      {issues && onFix && (
        <BatchFixPanel
          issues={issues}
          selected={selection}
          onSelectCritical={() => setPicked(initialSelection(issues))}
          onClearSelection={() => setPicked(new Set())}
          onFix={onFix}
        />
      )}
      {issues && <IssueTriageBar issues={issues} filters={filters} onChange={setFilters} />}
      <div className={WORKSPACE_GRID}>
        <IssueQueue
          issues={issues}
          filters={filters}
          selectedId={selectedId}
          citizensInTest={citizensInTest}
          batch={onFix ? { selection, toggle } : undefined}
        />
        {children}
      </div>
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
  /** The batch selection, when the batch fix panel is shown. */
  batch?: { selection: ReadonlySet<string>; toggle: (issueId: string) => void };
}

/** Sticky scrollable left-hand triage queue showing filtered issues and their key metadata. */
function IssueQueue({ issues, filters, selectedId, citizensInTest, batch }: IssueQueueProps) {
  const headingId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const shown = issues?.filter((issue) => matchesFilters(issue, filters)) ?? [];
  // Fixed issues sit out of the list unless the status filter asks for them, so they don't count towards it either.
  const total = (filters.status === 'fixed' ? issues : issues?.filter((issue) => issue.status !== 'fixed'))?.length ?? 0;
  const filterKey = `${filters.severity}:${filters.type}:${filters.status}`;

  useContentReveal(listRef, filterKey);

  return (
    <Pane
      scrollable
      aria-labelledby={headingId}
      className={STICKY_LIST}
      bodyClassName="p-0"
      header={
        <div className="flex items-baseline justify-between gap-2">
          <h2 id={headingId} className="text-title text-ink">
            {issues ? issuesWords.listCount(shown.length, total) : stepNames.issues}
          </h2>
        </div>
      }
    >
      {!issues && <LoadingRows rows={4} className="p-4" />}
      {issues && shown.length === 0 && <EmptyState title={issuesWords.noMatch(total)} className="px-4" />}
      {shown.length > 0 && (
        <ul ref={listRef} aria-labelledby={headingId}>
          {shown.map((issue) => (
            <IssueRow
              key={issue.id}
              issue={issue}
              reach={reachOf(issue, citizensInTest)}
              selected={issue.id === selectedId}
              batch={batch && {
                checked: batch.selection.has(issue.id),
                onToggle: isOpenIssue(issue) ? () => batch.toggle(issue.id) : undefined,
              }}
            />
          ))}
        </ul>
      )}
    </Pane>
  );
}
