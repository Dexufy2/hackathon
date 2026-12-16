import { History, OctagonAlert } from 'lucide-react';
import { AiNotice } from '@components/AiNotice/AiNotice';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { Pane } from '@components/Pane/Pane';
import { StageLoader, type StageStep } from '@components/StageLoader/StageLoader';
import { reportWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { withoutFullStop } from './reportFormat';
import { ReportSheet, type ReportSheetProps } from './ReportSheet';

// The Paper panel: no frame, just the A4 sheet on the paper ground, scrolling inside the panel. Its body is a labelled,
// focusable region so the keyboard can scroll it. Above the sheet, one quiet strip says how the summary stands: the
// API's refusal to start, the live summary StageLoader (or done/failed line), or that the summary is out of date.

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
const SHEET_WIDTH = 'mx-auto w-full max-w-[794px]';

/** Shows the summary's state above the A4 sheet in natural page flow. */
export function ReportPaper({ sheet, job, startError }: ReportPaperProps) {
  return (
    <Pane
      className={`report-paper ${FRAMELESS}`}
      header={<PaperStrip job={job} startError={startError} stale={sheet.stale} />}
      bodyLabel={reportWords.sheetLabel}
      bodyClassName="px-0 pt-0 pb-6"
    >
      <ReportSheet {...sheet} />
    </Pane>
  );
}

/** Builds the live steps for the summary-writing StageLoader from the job's latest event. */
function summarySteps(last?: JobEvent): StageStep[] {
  const drafting = last?.type === 'progress';
  return [
    {
      id: 'analyse',
      label: 'Analysing verified test results & microsimulation',
      state: drafting ? 'done' : 'active',
    },
    {
      id: 'draft',
      label: 'Drafting plain-English executive summary',
      detail: drafting ? last.message : undefined,
      state: drafting ? 'active' : 'pending',
    },
    {
      id: 'update',
      label: 'Updating report',
      state: 'pending',
    },
  ];
}

/** The strip above the sheet: the refusal to start, the live StageLoader or job line, and the out-of-date notice. */
function PaperStrip({ job, startError, stale }: { job: SummaryJobView; startError?: string | null; stale: boolean }) {
  const running = job.status === 'running';
  return (
    <div className={`${SHEET_WIDTH} grid gap-2`}>
      <p className="text-meta text-ink-muted">{reportWords.preview}</p>
      <AiNotice />
      {startError && (
        <p role="alert" className="flex items-start gap-2 text-table font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {startError}
        </p>
      )}
      {running ? (
        <StageLoader
          variant="inline"
          title="Writing executive summary"
          badge="AI reasoning"
          statusText={reportWords.writing}
          steps={summarySteps(job.last)}
          className="mt-1"
        />
      ) : (
        <JobProgressLine
          status={job.status}
          // The layout's own running words stay on the line; only a failure's message is passed through.
          last={job.last?.type === 'failed' ? job.last : undefined}
          runningText={reportWords.writing}
          doneText={reportWords.written}
          failedText={(message) => reportWords.writeFailed(withoutFullStop(message))}
        />
      )}
      {stale && !running && (
        <p className="flex items-start gap-2 text-table text-ink">
          <History aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
          {reportWords.stale}
        </p>
      )}
    </div>
  );
}
