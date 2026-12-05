import { History, OctagonAlert } from 'lucide-react';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { Pane } from '@components/Pane/Pane';
import { reportWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { withoutFullStop } from './reportFormat';
import { ReportSheet, type ReportSheetProps } from './ReportSheet';

// The Paper panel: no frame, just the A4 sheet on the paper ground, scrolling inside the panel. Its body is a labelled,
// focusable region so the keyboard can scroll it. Above the sheet, one quiet strip says how the summary stands: the
// API's refusal to start, the summary job's progress or failure, or that the summary is out of date.

export interface SummaryJobView {
  status: JobStatus;
  last?: JobEvent;
}

interface ReportPaperProps {
  sheet: ReportSheetProps;
  job: SummaryJobView;
  /** Why the API refused to start the summary, shown as it is. */
  startError?: string | null;
}

const FRAMELESS =
  'rounded-none border-0 bg-transparent [&>[data-slot=pane-header]]:border-0 [&>[data-slot=pane-header]]:px-0 [&>[data-slot=pane-header]]:pt-0';
const SHEET_WIDTH = 'mx-auto w-[780px] design:w-[794px]';

/** Shows the summary's state above the A4 sheet, which scrolls on its own. */
export function ReportPaper({ sheet, job, startError }: ReportPaperProps) {
  return (
    <Pane
      className={`report-paper ${FRAMELESS}`}
      header={<PaperStrip job={job} startError={startError} stale={sheet.stale} />}
      bodyLabel={reportWords.sheetLabel}
      bodyClassName="snap-y snap-proximity px-0 pt-0 pb-4"
    >
      <ReportSheet {...sheet} />
    </Pane>
  );
}

/** The strip above the sheet: the refusal to start, the job line, and the out-of-date notice, each when it applies. */
function PaperStrip({ job, startError, stale }: { job: SummaryJobView; startError?: string | null; stale: boolean }) {
  const running = job.status === 'running';
  return (
    <div className={`${SHEET_WIDTH} grid gap-1.5`}>
      <p className="text-meta text-ink-muted">{reportWords.preview}</p>
      {startError && (
        <p role="alert" className="flex items-start gap-2 text-table font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {startError}
        </p>
      )}
      <JobProgressLine
        status={job.status}
        // The layout's own running words stay on the line; only a failure's message is passed through.
        last={job.last?.type === 'failed' ? job.last : undefined}
        runningText={reportWords.writing}
        doneText={reportWords.written}
        failedText={(message) => reportWords.writeFailed(withoutFullStop(message))}
      />
      {stale && !running && (
        <p className="flex items-start gap-2 text-table text-ink">
          <History aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
          {reportWords.stale}
        </p>
      )}
    </div>
  );
}
