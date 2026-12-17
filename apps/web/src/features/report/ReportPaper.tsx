import { History, OctagonAlert } from 'lucide-react';
import type { ReportLanguage } from '@civic/core';
import { AiNotice } from '@components/AiNotice/AiNotice';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { Pane } from '@components/Pane/Pane';
import { StageLoader, type StageStep } from '@components/StageLoader/StageLoader';
import type { ReportWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { withoutFullStop } from './reportFormat';
import { useReportLanguage } from './reportLanguage';
import { ReportLanguageSwitch } from './ReportLanguageSwitch';
import { ReportSheet, type ReportSheetProps } from './ReportSheet';

// The Paper panel: no frame, just the A4 sheet on the paper ground, scrolling inside the panel. Its body is a labelled,
// focusable region so the keyboard can scroll it. Above the sheet, one quiet strip says how the summary stands: the
// API's refusal to start, the live summary StageLoader (or done/failed line), or that the summary is out of date. Its
// first line names the A4 preview and holds the report's language switch; the strip never prints.

export interface SummaryJobView {
  status: JobStatus;
  last?: JobEvent;
}

interface ReportPaperProps {
  sheet: ReportSheetProps;
  job: SummaryJobView;
  /** Why the API refused to start the summary, shown as it is. */
  startError?: string | null;
  /** Called with the language the officer picks; without it there is no switch. */
  onLanguageChange?: (language: ReportLanguage) => void;
}

const FRAMELESS =
  'rounded-none border-0 bg-transparent [&>[data-slot=pane-header]]:border-0 [&>[data-slot=pane-header]]:px-0 [&>[data-slot=pane-header]]:pt-0';
const SHEET_WIDTH = 'mx-auto w-full max-w-[794px]';

/** Shows the summary's state above the A4 sheet in natural page flow. */
export function ReportPaper({ sheet, job, startError, onLanguageChange }: ReportPaperProps) {
  const { words } = useReportLanguage();
  return (
    <Pane
      className={`report-paper ${FRAMELESS}`}
      header={<PaperStrip job={job} startError={startError} stale={sheet.stale} onLanguageChange={onLanguageChange} />}
      bodyLabel={words.sheetLabel}
      bodyClassName="px-0 pt-0 pb-6"
    >
      <ReportSheet {...sheet} />
    </Pane>
  );
}

/** Builds the live steps for the summary-writing StageLoader from the job's latest event. */
function summarySteps(words: ReportWords, readText: (text: string) => string, last?: JobEvent): StageStep[] {
  const drafting = last?.type === 'progress';
  return [
    {
      id: 'analyse',
      label: words.stepAnalyse,
      state: drafting ? 'done' : 'active',
    },
    {
      id: 'draft',
      label: words.stepDraft,
      detail: drafting ? readText(last.message) : undefined,
      state: drafting ? 'active' : 'pending',
    },
    {
      id: 'update',
      label: words.stepUpdate,
      state: 'pending',
    },
  ];
}

/** The strip above the sheet: the refusal to start, the live StageLoader or job line, and the out-of-date notice. */
function PaperStrip({ job, startError, stale, onLanguageChange }: {
  job: SummaryJobView;
  startError?: string | null;
  stale: boolean;
  onLanguageChange?: (language: ReportLanguage) => void;
}) {
  const { language, words, text, aiNotice } = useReportLanguage();
  const running = job.status === 'running';
  return (
    <div className={`${SHEET_WIDTH} grid gap-2`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-meta text-ink-muted">{words.preview}</p>
        {onLanguageChange && <ReportLanguageSwitch language={language} onChange={onLanguageChange} />}
      </div>
      <AiNotice about={aiNotice} />
      {startError && (
        <p role="alert" className="flex items-start gap-2 text-table font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {startError}
        </p>
      )}
      {running ? (
        <StageLoader
          variant="inline"
          title={words.writingTitle}
          badge={words.writingBadge}
          statusText={words.writing}
          steps={summarySteps(words, text, job.last)}
          className="mt-1"
        />
      ) : (
        <JobProgressLine
          status={job.status}
          // The layout's own running words stay on the line; only a failure's message is passed through.
          last={job.last?.type === 'failed' ? job.last : undefined}
          runningText={words.writing}
          doneText={words.written}
          failedText={(message) => words.writeFailed(withoutFullStop(text(message)))}
        />
      )}
      {stale && !running && (
        <p className="flex items-start gap-2 text-table text-ink">
          <History aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
          {words.stale}
        </p>
      )}
    </div>
  );
}
