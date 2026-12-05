import { Hourglass, OctagonAlert } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { retestWords } from '@constants/copy';
import { MessagePane } from './MessagePane';
import { RetestChangePanel } from './RetestChangePanel';
import type { RetestChange } from './retestFacts';

// Retest before the latest confirmed version has been retested: the change on the left, and on the right the one action
// that replays the test citizens on it. The retest makes no AI calls. A failure keeps the API's words, with Try again.

interface RetestPendingProps {
  version: number;
  suiteSize: number;
  change?: RetestChange;
  running: boolean;
  error?: string;
  onRetest: () => void;
  onStartNextVersion?: () => void;
}

/** Shows a version still waiting for its retest, with the button that runs it. */
export function RetestPending({ version, suiteSize, change, running, error, onRetest, onStartNextVersion }: RetestPendingProps) {
  const columns = change ? 'grid-cols-[482px_minmax(0,1fr)] design:grid-cols-[532px_minmax(0,1fr)]' : 'grid-cols-1';
  const action = (
    <div className="grid gap-2">
      <ActionWithReason label={error ? retestWords.tryAgain : retestWords.retest(version)} busy={running} onClick={onRetest} />
      <p role="status" className="flex items-start gap-2 text-table">
        {running && (
          <>
            <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
            <span className="text-ink">{retestWords.replaying(suiteSize, version)}</span>
          </>
        )}
        {!running && error && (
          <>
            <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-blocked" />
            <span className="font-semibold text-blocked">{retestWords.retestFailed(error)}</span>
          </>
        )}
      </p>
    </div>
  );
  return (
    <div className={`grid h-full min-h-0 gap-gutter ${columns}`}>
      {change && <RetestChangePanel change={change} onStartNextVersion={onStartNextVersion} />}
      <MessagePane
        heading={retestWords.resultsTitle(version)}
        title={retestWords.needsRetest(version)}
        body={retestWords.needsRetestBody}
        action={action}
      />
    </div>
  );
}
