import { useEffect, useRef, type ReactNode } from 'react';
import type { ImpactDelta, PopulationImpact, ReportLanguage } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { shellWords, stepNames } from '@constants/copy';
import type { ReportSection } from '@domain/reports';
import { ReportActions, type ReportBack } from './ReportActions';
import { ReportContents } from './ReportContents';
import { jumpToSection, numberSections } from './reportFormat';
import { ReportPaper, type SummaryJobView } from './ReportPaper';
import { ReportLanguageContext, reportLanguagePack, useReportLanguage } from './reportLanguage';
import './print.css';

// The Report step: a readable A4 report with a sticky contents rail, an AI-written summary, and Write the summary and
// Save as PDF in the bar pinned to the foot of the window, where every step keeps its next step. Presentational: the
// report, summary job state and callbacks arrive as props from ReportRoute. On wide screens Contents sits sticky beside
// the naturally scrolling A4 sheet; on narrower screens it stacks cleanly above. The report shows in the language it is
// given (English unless told otherwise); the switch above the sheet asks the route for the other one.

/** The report as the screen needs it; the API's Report also carries stale, which a test may leave out. */
export interface ReportView {
  sections: ReportSection[];
  writtenAt?: string;
  stale?: boolean;
  populationImpact?: PopulationImpact;
  impactDelta?: ImpactDelta;
}

export interface ReportScreenProps {
  /** The report from the API; left out while it loads. */
  report?: ReportView;
  projectName?: string;
  /** The latest confirmed version, named under the report's title. */
  versionNumber?: number;
  /** No test run has finished yet. */
  locked?: boolean;
  /** The locked state's way on, to the step whose work unlocks the report. */
  unlockAction?: ReactNode;
  /** Why the report couldn't be read, when there is none to show. */
  loadError?: string | null;
  onRetryLoad?: () => void;
  /** The pinned bar's way back to the step before the report. */
  back?: ReportBack;
  /** The summary job; idle when left out. */
  job?: SummaryJobView;
  /** The request to start the summary job is on its way. */
  starting?: boolean;
  /** Why the API refused to start the summary job, as it said it. */
  startError?: string | null;
  onWrite?: () => void;
  /** Heading id of a section to scroll into view and focus once the report is shown. */
  sectionId?: string;
  /** The language the report is shown in; English when left out. */
  language?: ReportLanguage;
  /** Called with the language the officer picks; without it the report shows no language switch. */
  onLanguageChange?: (language: ReportLanguage) => void;
}

const IDLE: SummaryJobView = { status: 'idle' };
const GRID = 'grid grid-cols-1 items-start gap-6 split:grid-cols-[minmax(0,1fr)_224px] split:gap-8 design:grid-cols-[minmax(0,1fr)_248px]';

/** Shows the report screen in its state: locked, loading, failed to load, or the contents beside the A4 sheet. */
export function ReportScreen(props: ReportScreenProps) {
  return (
    <ReportLanguageContext.Provider value={reportLanguagePack(props.language ?? 'en')}>
      <ReportState {...props} />
    </ReportLanguageContext.Provider>
  );
}

/** Picks the screen's state: locked, failed to load, loading, or the report. */
function ReportState(props: ReportScreenProps) {
  const { report, locked = false, unlockAction, loadError, onRetryLoad } = props;
  const { words } = useReportLanguage();
  if (locked) return <MessagePane title={words.locked} action={unlockAction} />;
  if (!report && loadError) return <MessagePane title={words.loadFailed} body={loadError} onRetry={onRetryLoad} />;
  if (!report) return <LoadingReport />;
  return <LoadedReport {...props} report={report} />;
}

/** Lays out the contents beside the sheet once the report has arrived. */
function LoadedReport({
  report,
  projectName,
  versionNumber,
  back,
  job = IDLE,
  starting = false,
  startError,
  onWrite,
  sectionId,
  onLanguageChange,
}: ReportScreenProps & { report: ReportView }) {
  const sections = numberSections(report.sections);
  const jumpedTo = useRef<string | undefined>(undefined);
  const hasTarget = sectionId !== undefined && sections.some((item) => item.headingId === sectionId);
  useEffect(() => {
    if (!sectionId) {
      jumpedTo.current = undefined;
      return;
    }
    if (!hasTarget || jumpedTo.current === sectionId) return;
    jumpedTo.current = sectionId;
    jumpToSection(sectionId);
  }, [sectionId, hasTarget]);
  const stale = report.stale ?? false;
  const writing = starting || job.status === 'running';
  const sheet = {
    sections,
    projectName,
    versionNumber,
    writtenAt: report.writtenAt,
    stale,
    populationImpact: report.populationImpact,
    impactDelta: report.impactDelta,
  };
  return (
    <div className="flex flex-col gap-5">
      <div className={GRID}>
        <ReportContents sections={sections} />
        <ReportPaper sheet={sheet} job={job} startError={startError} onLanguageChange={onLanguageChange} />
      </div>
      <ReportActions back={back} writtenAt={report.writtenAt} stale={stale} writing={writing} onWrite={() => onWrite?.()} />
    </div>
  );
}

/** Holds the two columns with still rows while the report loads. */
function LoadingReport() {
  const { words } = useReportLanguage();
  return (
    <div className={GRID}>
      <Pane header={<p className="text-meta text-ink-muted">{words.preview}</p>}>
        <LoadingRows />
      </Pane>
      <Pane header={<h2 className="text-title text-ink">{words.contents}</h2>}>
        <LoadingRows rows={5} />
      </Pane>
    </div>
  );
}

/** One panel with a single message: the locked line with its way on, or why the report couldn't be read with Try again. */
function MessagePane({ title, body, onRetry, action }: { title: string; body?: string | null; onRetry?: () => void; action?: ReactNode }) {
  const retry = onRetry && (
    <Button variant="outline" onClick={onRetry}>
      {shellWords.tryAgain}
    </Button>
  );
  return (
    <Pane header={<h2 className="text-title text-ink">{stepNames.report}</h2>}>
      <EmptyState title={title} body={body ?? undefined} action={action ?? retry} />
    </Pane>
  );
}
