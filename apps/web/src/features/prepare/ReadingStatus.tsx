import { useId } from 'react';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import type { ReadingCounts } from './readingProgress';

// The reading job's line above the review while it runs or after it stopped: its progress, or why it stopped with
// Try again (which says that reading again uses AI).

/** What the screen knows about the reading job: running (with its line and counts) or failed (with its event). */
export interface BarJob {
  state: 'idle' | 'running' | 'failed';
  /** The line while running, such as "Reading clauses 1 to 12" or "Uploading policy.pdf". */
  line?: string;
  /** Structured clause progress for the focused StageLoader when reading events arrive. */
  counts?: ReadingCounts;
  /** The failed event, for its message. */
  failed?: JobEvent;
}

/** Shows the reading job's line, or nothing while no job runs. */
export function ReadingStatus({ job, onRetry }: { job: BarJob; onRetry?: () => void }) {
  if (job.state === 'idle') return null;
  const last: JobEvent | undefined = job.state === 'failed' ? job.failed : job.line ? { type: 'progress', message: job.line } : undefined;
  return (
    <section aria-label={prepareWords.readingStatus} className="rounded-panel border border-hairline bg-panel px-5 py-4 design:px-6">
      <JobProgressLine
        status={job.state}
        last={last}
        runningText={prepareWords.reading}
        failedText={prepareWords.readingStopped}
        actions={job.state === 'failed' && onRetry && <TryAgain onRetry={onRetry} />}
      />
    </section>
  );
}

/** Shows Try again with the line that says reading again uses AI, since every Try again here starts a new reading. */
function TryAgain({ onRetry }: { onRetry: () => void }) {
  const noteId = useId();
  return (
    <div className="grid justify-items-start gap-1 sm:justify-items-end">
      <Button variant="outline" size="sm" aria-describedby={noteId} onClick={onRetry}>
        {prepareWords.tryAgain}
      </Button>
      <p id={noteId} className="max-w-[260px] text-meta text-ink-muted sm:text-right">
        {prepareWords.readingUsesAi}
      </p>
    </div>
  );
}
