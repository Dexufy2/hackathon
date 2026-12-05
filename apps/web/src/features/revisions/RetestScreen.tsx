import { useId } from 'react';
import type { Citizen, RetestResult } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { Pane } from '@components/Pane/Pane';
import { retestWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { ProblemLine } from './ProblemLine';
import { RetestChangePanel } from './RetestChangePanel';
import { RetestCounts } from './RetestCounts';
import { SettleIssueRow, type MarkFixedHandler } from './SettleIssueRow';
import { SideEffectBanner, type DecideHandler } from './SideEffectBanner';
import { TransitionTable } from './TransitionTable';
import type { IssueToSettle, RetestChange } from './retestFacts';

// The Retest screen, drawn from data alone: the read-only change on the left, and on the right how every test
// citizen moved. The right panel runs in the layout's order: the side-effect banner first (when the change took the
// claim away from anyone), the four counts, the transition table with side effects first, then each issue the change
// touched with Mark fixed. "Look for new issues" sits in the action bar with its progress line. RetestRoute feeds it.

/** The discovery job behind "Look for new issues", as RetestRoute follows it. */
export interface DiscoveryState {
  status: JobStatus;
  last?: JobEvent;
  /** The cancel request is on its way. */
  stopping?: boolean;
  /** What the finished search found, such as "No new issues found." */
  doneText?: string;
  /** The API's refusal to start, shown as it is. */
  startError?: string;
  onStart: () => void;
  onStop: () => void;
}

export interface RetestScreenProps {
  result: RetestResult;
  citizens: Citizen[];
  /** The retests before this one, oldest first, so a citizen fixed earlier reads "Still fixed". */
  earlier?: RetestResult[];
  /** The change between the two versions; left out, only the results panel shows. */
  change?: RetestChange;
  issues?: IssueToSettle[];
  /** The officer has just run this retest, so the table plays its motion once. */
  fresh?: boolean;
  onDecide?: DecideHandler;
  onMarkFixed?: MarkFixedHandler;
  discovery?: DiscoveryState;
  onStartNextVersion?: () => void;
}

/** Shows a retest: the change, the side-effect banner, the four counts, the table, the issues and Look for new issues. */
export function RetestScreen(props: RetestScreenProps) {
  const { change, onStartNextVersion } = props;
  const columns = change ? 'grid-cols-[482px_minmax(0,1fr)] design:grid-cols-[532px_minmax(0,1fr)]' : 'grid-cols-1';
  return (
    <div className={`grid h-full min-h-0 gap-gutter ${columns}`}>
      {change && <RetestChangePanel change={change} onStartNextVersion={onStartNextVersion} />}
      <RetestResults {...props} />
    </div>
  );
}

/** Draws the results panel: banner, counts, table and issues, with Look for new issues in the action bar. */
function RetestResults({ result, citizens, earlier, issues = [], fresh, onDecide, onMarkFixed, discovery }: RetestScreenProps) {
  const titleId = useId();
  const nothingMoved = result.transitions.every((transition) => transition.before === transition.after);
  return (
    <Pane
      aria-labelledby={titleId}
      header={
        <>
          <h2 id={titleId} className="text-title text-ink">
            {retestWords.resultsTitle(result.toVersion)}
          </h2>
          <p className="text-meta text-ink-muted">{retestWords.replayed(result.transitions.length)}</p>
        </>
      }
      actions={discovery && <DiscoveryBar discovery={discovery} />}
    >
      <SideEffectBanner result={result} citizens={citizens} onDecide={onDecide} className="mb-3" />
      <RetestCounts result={result} />
      {nothingMoved && <p className="mt-3 text-body text-ink">{retestWords.nothingChanged(result.toVersion + 1)}</p>}
      <TransitionTable result={result} citizens={citizens} earlier={earlier} fresh={fresh} className="mt-2" />
      {issues.length > 0 && (
        <section className="mt-5" aria-label={retestWords.issuesTitle}>
          <h3 className="text-table font-semibold text-ink">{retestWords.issuesTitle}</h3>
          <ul>
            {issues.map(({ issue, fixedAt, clauseUnclear }) => (
              <SettleIssueRow
                key={issue.id}
                issue={issue}
                fixedAt={fixedAt}
                clauseUnclear={clauseUnclear}
                result={result}
                citizens={citizens}
                onMarkFixed={onMarkFixed}
              />
            ))}
          </ul>
        </section>
      )}
    </Pane>
  );
}

/** The action bar: Look for new issues (it uses AI credit), then the search's progress line with Stop. */
function DiscoveryBar({ discovery }: { discovery: DiscoveryState }) {
  const { status, last, stopping, doneText, startError, onStart, onStop } = discovery;
  const running = status === 'running';
  const failedKind = last?.type === 'failed' ? last.kind : undefined;
  // Stopped before the AI answered, the search simply ends with nothing added.
  const stopped = failedKind === 'cancelled';
  // A used-up AI budget is shown as the API words it, since it says how to raise the limit.
  const failedText = failedKind === 'budget' ? undefined : retestWords.lookFailed;
  return (
    <div className="grid w-full gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ActionWithReason label={retestWords.lookForNew} variant="secondary" busy={running} onClick={onStart} />
        <span className="text-meta text-ink-muted">{retestWords.lookUsesAi}</span>
      </div>
      {startError && <ProblemLine>{startError}</ProblemLine>}
      <JobProgressLine
        status={stopped ? 'done' : status}
        last={last}
        runningText={retestWords.looking}
        onStop={onStop}
        stopping={stopping}
        stopConfirm={retestWords.stopLooking}
        doneText={stopped ? retestWords.lookStopped : doneText}
        failedText={failedText}
      />
    </div>
  );
}
