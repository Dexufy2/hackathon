import { useRef, useState, useId } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ActionBar, ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Button } from '@components/ui/button';
import { reportWords } from '@constants/copy';
import { reportUiWords } from './reportCopy';
import { formatWhen } from './reportFormat';

// The report's two actions, in the bar pinned to the foot of the window where every step keeps its next step: the way
// back and how the summary stands on the left, then Write the summary and Save as PDF on the right, the primary one last. Writing again
// asks first, because it replaces the current summary. Save as PDF opens the browser's print, held back while the
// summary is being written. Write the summary is the primary action until a current summary exists; then Save as PDF is.

/** The bar's way back: the step's name for the button, and where it goes. */
export interface ReportBack {
  stepName: string;
  onBack: () => void;
}

interface ReportActionsProps {
  /** The way back to the step before the report; left out, the bar has none. */
  back?: ReportBack;
  /** When the summary was written; left out, there is no summary yet, and writing again would replace nothing. */
  writtenAt?: string;
  /** The summary's results changed after it was written. */
  stale: boolean;
  /** The summary job is starting or running. */
  writing: boolean;
  onWrite: () => void;
}

/** Shows the way back and the summary's state beside Write the summary (asking first when it would replace one) and Save as PDF. */
export function ReportActions({ back, writtenAt, stale, writing, onWrite }: ReportActionsProps) {
  const [asking, setAsking] = useState(false);
  const confirmId = useId();
  const writeButton = useRef<HTMLButtonElement>(null);
  const written = writtenAt !== undefined;
  const writeFirst = !written || stale;

  /** Starts the job at once for a first summary; otherwise opens the question. */
  const pressWrite = () => {
    if (written) setAsking(true);
    else onWrite();
  };

  const write = (
    <ActionWithReason
      key="write"
      ref={writeButton}
      label={reportWords.writeSummary}
      variant={writeFirst ? 'primary' : 'secondary'}
      busy={writing}
      onClick={pressWrite}
      aria-expanded={written ? asking : undefined}
      aria-controls={written ? confirmId : undefined}
    />
  );
  const save = (
    <ActionWithReason
      key="save"
      label={reportWords.savePdf}
      variant={writeFirst ? 'secondary' : 'primary'}
      disabledReason={writing ? reportWords.waitForSummary : undefined}
      onClick={() => window.print()}
    />
  );

  return (
    <ActionBar aria-label={reportUiWords.barLabel} data-slot="pane-actions">
      <ActionBarLead>
        {back && (
          <Button type="button" variant="outline" onClick={back.onBack}>
            <ArrowLeft aria-hidden="true" data-icon="inline-start" />
            {reportUiWords.backTo(back.stepName)}
          </Button>
        )}
        <p>{summaryLine(writtenAt, stale, writing)}</p>
      </ActionBarLead>
      <ActionBarActions>{writeFirst ? [save, write] : [write, save]}</ActionBarActions>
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
        className="mt-0 basis-full"
      />
    </ActionBar>
  );
}

/** The bar's one line on the summary: being written, out of date, written when, or not written yet. */
function summaryLine(writtenAt: string | undefined, stale: boolean, writing: boolean): string {
  if (writing) return reportUiWords.summaryWriting;
  if (writtenAt === undefined) return reportWords.notWrittenOnPaper;
  if (stale) return reportUiWords.summaryOutOfDate;
  const when = formatWhen(writtenAt);
  return when ? `${reportWords.summaryWritten} ${when}` : reportWords.written;
}
