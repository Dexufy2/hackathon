import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { retestWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { ProblemLine } from './ProblemLine';

// "Look for new issues" on Results: the button (it uses AI), then the search's progress line with Stop.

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

/** The action bar: Look for new issues (it uses AI), then the search's progress line with Stop. */
export function DiscoveryBar({ discovery }: { discovery: DiscoveryState }) {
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
