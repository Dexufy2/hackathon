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
import { RetestImpactDeltaCard } from './RetestImpactDeltaCard';
import { RetestVerdict } from './RetestVerdict';
import { SettleIssueRow, type MarkFixedHandler } from './SettleIssueRow';
import { SideEffectBanner, type DecideHandler } from './SideEffectBanner';
import { TransitionTable } from './TransitionTable';
import type { IssueToSettle, RetestChange, RetestVerdictFacts } from './retestFacts';

// The Results screen (step 6, at /retest), laid out vertically-first for clarity at every resolution: a one-line
// verdict with the two ways out of the fix loop (Start the next version, Go to Report) at the top, then any side-effect
// warning banner across the full width, followed by the full-width read-only clause change card, and
// then the spacious full-width results panel holding the four-card count strip, horizontally-safe transition table,
// touched issues with Mark fixed, and the Look for new issues action bar. Pure presentation; RetestRoute feeds it.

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
  /** What the version fixed and what is left, for the verdict at the top. */
  verdict?: RetestVerdictFacts;
  onOpenReport?: () => void;
}

/** Shows a retest vertically: the verdict, any side-effect banner, the clause change summary, and the results panel. */
export function RetestScreen(props: RetestScreenProps) {
  const { result, citizens, change, onDecide, onStartNextVersion, verdict, onOpenReport } = props;
  return (
    <div className="flex flex-col gap-gutter">
      {verdict && <RetestVerdict verdict={verdict} onStartNextVersion={onStartNextVersion} onOpenReport={onOpenReport} />}
      <SideEffectBanner result={result} citizens={citizens} onDecide={onDecide} />
      {/* With the verdict on screen, Start the next version lives there beside Go to Report. */}
      {change && <RetestChangePanel change={change} onStartNextVersion={verdict ? undefined : onStartNextVersion} />}
      <RetestResults {...props} />
    </div>
  );
}

/** Draws the full-width results panel: four count cards, transition table, touched issues, and Look for new issues. */
function RetestResults({ result, citizens, earlier, issues = [], fresh, onMarkFixed, discovery }: RetestScreenProps) {
  const titleId = useId();
  const nothingMoved = result.transitions.every((transition) => transition.before === transition.after);
  return (
    <Pane
      aria-labelledby={titleId}
      header={
        <div>
          <h2 id={titleId} className="text-title text-ink">
            {retestWords.resultsTitle(result.toVersion)}
          </h2>
          <p className="mt-0.5 text-meta text-ink-muted">{retestWords.replayed(result.transitions.length)}</p>
        </div>
      }
      actions={discovery && <DiscoveryBar discovery={discovery} />}
    >
      <RetestCounts result={result} />
      {result.impactDelta && <RetestImpactDeltaCard delta={result.impactDelta} fresh={fresh} className="mt-4" />}
      {nothingMoved && <p className="mt-4 text-body text-ink">{retestWords.nothingChanged(result.toVersion + 1)}</p>}
      <TransitionTable result={result} citizens={citizens} earlier={earlier} fresh={fresh} className="mt-5" />
      {issues.length > 0 && (
        <section className="mt-6 border-t border-hairline pt-5" aria-label={retestWords.issuesTitle}>
          <h3 className="text-title text-ink">{retestWords.issuesTitle}</h3>
          <ul className="mt-2">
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

/** The action bar: Look for new issues (it uses AI), then the search's progress line with Stop. */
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
