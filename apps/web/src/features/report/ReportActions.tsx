import { useId, useRef, useState } from 'react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { reportWords } from '@constants/copy';

// The report's two actions, stacked to fit the 264 px Contents panel. "Write the summary" runs the AI summary job: it
// says plainly that it uses AI, and once a summary exists it asks first, because writing again replaces it and costs
// again. "Save as PDF" opens the browser's print, held back while the summary is being written. Write the summary is
// the primary action until a current summary exists; then Save as PDF is.

interface ReportActionsProps {
  /** A summary exists, so writing again replaces it. */
  written: boolean;
  /** The summary's results changed after it was written. */
  stale: boolean;
  /** The summary job is starting or running. */
  writing: boolean;
  onWrite: () => void;
}

/** Shows Write the summary (asking first when it would replace one), its AI cost line, and Save as PDF. */
export function ReportActions({ written, stale, writing, onWrite }: ReportActionsProps) {
  const [asking, setAsking] = useState(false);
  const confirmId = useId();
  const costId = useId();
  const writeButton = useRef<HTMLButtonElement>(null);
  const writeFirst = !written || stale;

  /** Starts the job at once for a first summary; otherwise opens the question. */
  const pressWrite = () => {
    if (written) setAsking(true);
    else onWrite();
  };

  return (
    <div className="flex w-full flex-col items-start gap-3">
      <ActionWithReason
        ref={writeButton}
        label={reportWords.writeSummary}
        variant={writeFirst ? 'primary' : 'secondary'}
        busy={writing}
        onClick={pressWrite}
        aria-describedby={costId}
        aria-expanded={written ? asking : undefined}
        aria-controls={written ? confirmId : undefined}
      />
      <InlineConfirm
        id={confirmId}
        open={asking}
        title={reportWords.writeAgainTitle}
        body={reportWords.writeAgainBody}
        confirmLabel={reportWords.writeAgain}
        tone="destructive"
        returnFocusRef={writeButton}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onWrite();
        }}
        className="mt-0"
      />
      <p id={costId} className="text-meta text-ink-muted">
        {reportWords.aiCost}
      </p>
      <ActionWithReason
        label={reportWords.savePdf}
        variant={writeFirst ? 'secondary' : 'primary'}
        disabledReason={writing ? reportWords.waitForSummary : undefined}
        onClick={() => window.print()}
      />
    </div>
  );
}
