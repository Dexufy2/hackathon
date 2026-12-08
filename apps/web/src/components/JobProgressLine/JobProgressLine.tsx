import { useId, useState, type ReactNode } from 'react';
import { CircleCheck, LoaderCircle, OctagonAlert } from 'lucide-react';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Button } from '@components/ui/button';
import { jobWords, stopJobWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { cn } from '@utils/cn';

// A running job as one plain line: the latest progress message (or the screen's own words before one arrives), a
// Stop button where the job can be cancelled, and the failure in the blocked style when it fails. Stopping always asks
// first, inline. Only the line itself is the live region, so the buttons and the question are never re-announced.

export interface StopConfirmWords {
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel?: string;
}

const DEFAULT_STOP: StopConfirmWords = {
  title: stopJobWords.title,
  body: stopJobWords.body,
  confirmLabel: stopJobWords.stop,
  cancelLabel: stopJobWords.keepGoing,
};

export interface JobProgressLineProps {
  status: JobStatus;
  /** The job's latest event, from useJobEvents. */
  last?: JobEvent;
  /** What to say while running before any progress message arrives, such as "Reading the policy". */
  runningText: string;
  /** Given, a Stop button shows while the job runs; it asks first, then calls this. */
  onStop?: () => void;
  stopLabel?: string;
  /** The stop question, when a screen needs its own words, as Test's "Stop the test? …" [Stop the test] [Cancel]. */
  stopConfirm?: StopConfirmWords;
  /**
   * While the stop request is on its way. Given, Confirm keeps the question open and busy while this is true, so it
   * can't be sent twice; it closes when the job stops running, and comes back to life if the stop fails (false again).
   * Left out, the question closes as soon as Stop is confirmed.
   */
  stopping?: boolean;
  /** A quiet line once the job is done; left out, the line is empty when done. */
  doneText?: string;
  /** Words the failure in the screen's own sentence, such as (m) => `We couldn't write the summary: ${m}.` */
  failedText?: (message: string) => string;
  /** Buttons beside the line, outside the live region, such as Try again after a failure. */
  actions?: ReactNode;
  className?: string;
}

/** Shows a job's progress as one line, with Stop (asked first) while it runs and the failure if it fails. */
export function JobProgressLine(props: JobProgressLineProps) {
  const { status, last, runningText, onStop, stopLabel = stopJobWords.stop, stopConfirm = DEFAULT_STOP, stopping } = props;
  const { doneText, failedText, actions, className } = props;
  const [asking, setAsking] = useState(false);
  const confirmId = useId();
  const canStop = status === 'running' && onStop !== undefined;
  // The job ended while the question was open: drop the question, so it can't reappear for the next job.
  if (asking && !canStop) setAsking(false);

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p role="status" aria-live="polite" className="flex min-w-0 flex-1 items-start gap-2 text-table">
          <LineContent status={status} last={last} runningText={runningText} doneText={doneText} failedText={failedText} />
        </p>
        {canStop && (
          <Button variant="outline" size="sm" aria-expanded={asking} aria-controls={confirmId} onClick={() => setAsking(true)}>
            {stopLabel}
          </Button>
        )}
        {actions && <div className="flex flex-none flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {status === 'running' && (
        <div aria-hidden="true" className="civic-progress-track mt-2">
          <div className="civic-progress-bar" />
        </div>
      )}
      {canStop && (
        <InlineConfirm
          id={confirmId}
          open={asking}
          title={stopConfirm.title}
          body={stopConfirm.body}
          confirmLabel={stopConfirm.confirmLabel}
          cancelLabel={stopConfirm.cancelLabel}
          tone="default"
          busy={stopping}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            // A screen that tracks the request keeps the question open (and busy) until the job stops.
            if (stopping === undefined) setAsking(false);
            onStop();
          }}
        />
      )}
    </div>
  );
}

type LineProps = Pick<JobProgressLineProps, 'status' | 'last' | 'runningText' | 'doneText' | 'failedText'>;

/** Writes the line for the job's state: nothing when idle, the latest message while running, the failure, or done. */
function LineContent({ status, last, runningText, doneText, failedText }: LineProps) {
  if (status === 'running') {
    return (
      <>
        <LoaderCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 animate-spin text-signboard" />
        <span className="min-w-0 font-medium text-ink">{last?.type === 'progress' ? last.message : runningText}</span>
      </>
    );
  }
  if (status === 'failed') {
    return (
      <>
        <OctagonAlert data-slot="failed-sign" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-blocked" />
        <span className="min-w-0 font-semibold text-blocked">{failureText(last, failedText)}</span>
      </>
    );
  }
  if (status === 'done' && doneText) {
    return (
      <>
        <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-can" />
        <span className="min-w-0 text-ink">{doneText}</span>
      </>
    );
  }
  return null;
}

/** Words a failure: the failed event's message, in the screen's sentence when given, or a plain line without one. */
function failureText(last: JobEvent | undefined, failedText: JobProgressLineProps['failedText']): string {
  if (last?.type !== 'failed') return jobWords.stoppedEarly;
  return failedText ? failedText(last.message) : last.message;
}
