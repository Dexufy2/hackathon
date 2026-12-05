import { useId, useState } from 'react';
import { CircleCheck, Hourglass, OctagonAlert } from 'lucide-react';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Button } from '@components/ui/button';
import { stopJobWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { cn } from '@utils/cn';

// A running job as one plain line: the latest progress message (or the screen's own words before one arrives), a
// Stop button where the job can be cancelled, and the failure in the blocked style when it fails. Stopping always asks
// first, inline. Only the line itself is the live region, so the Stop button and its question are never re-announced.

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
  /** A quiet line once the job is done; left out, the line is empty when done. */
  doneText?: string;
  className?: string;
}

/** Shows a job's progress as one line, with Stop (asked first) while it runs and the failure if it fails. */
export function JobProgressLine(props: JobProgressLineProps) {
  const { status, last, runningText, onStop, stopLabel = stopJobWords.stop, stopConfirm = DEFAULT_STOP, doneText, className } = props;
  const [asking, setAsking] = useState(false);
  const confirmId = useId();
  const canStop = status === 'running' && onStop !== undefined;
  // The job ended while the question was open: drop the question, so it can't reappear for the next job.
  if (asking && !canStop) setAsking(false);

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p role="status" aria-live="polite" className="flex min-w-0 flex-1 items-start gap-2 text-table">
          <LineContent status={status} last={last} runningText={runningText} doneText={doneText} />
        </p>
        {canStop && (
          <Button variant="outline" size="sm" aria-expanded={asking} aria-controls={confirmId} onClick={() => setAsking(true)}>
            {stopLabel}
          </Button>
        )}
      </div>
      {canStop && (
        <InlineConfirm
          id={confirmId}
          open={asking}
          title={stopConfirm.title}
          body={stopConfirm.body}
          confirmLabel={stopConfirm.confirmLabel}
          cancelLabel={stopConfirm.cancelLabel}
          tone="default"
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            onStop();
          }}
        />
      )}
    </div>
  );
}

/** Writes the line for the job's state: nothing when idle, the latest message while running, the failure, or done. */
function LineContent({ status, last, runningText, doneText }: Pick<JobProgressLineProps, 'status' | 'last' | 'runningText' | 'doneText'>) {
  if (status === 'running') {
    return (
      <>
        <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
        <span className="min-w-0 text-ink">{last?.type === 'progress' ? last.message : runningText}</span>
      </>
    );
  }
  if (status === 'failed') {
    return (
      <>
        <OctagonAlert data-slot="failed-sign" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-blocked" />
        <span className="min-w-0 font-semibold text-blocked">{last?.type === 'failed' ? last.message : runningText}</span>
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
