import { useEffect, useRef } from 'react';
import type { ImpactDelta, PopulationImpact } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { reportWords, shellWords, stepNames } from '@constants/copy';
import type { ReportSection } from '@domain/reports';
import { ReportActions } from './ReportActions';
import { ReportContents } from './ReportContents';
import { jumpToSection, numberSections } from './reportFormat';
import { ReportPaper, type SummaryJobView } from './ReportPaper';
import './print.css';

// The Report step: a readable A4 report with a contents rail, an AI-written summary, and Save as PDF through the
// browser's print. It is presentational: the report, the summary job's state and the callbacks arrive as props, and
// ReportRoute fetches them. Two columns fill the panel area, Contents 264 and Paper 880 (224 and 812 at 1280); only the
// contents list and the sheet scroll.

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
  /** Why the report couldn't be read, when there is none to show. */
  loadError?: string | null;
  onRetryLoad?: () => void;
  /** The summary job; idle when left out. */
  job?: SummaryJobView;
  /** The request to start the summary job is on its way. */
  starting?: boolean;
  /** Why the API refused to start the summary job, as it said it. */
  startError?: string | null;
  onWrite?: () => void;
  /** Heading id of a section to scroll into view and focus once the report is shown. */
  sectionId?: string;
}

const IDLE: SummaryJobView = { status: 'idle' };
const GRID = 'grid h-full min-h-0 grid-cols-[224px_minmax(0,1fr)] gap-gutter design:grid-cols-[264px_minmax(0,1fr)]';

/** Shows the report screen in its state: locked, loading, failed to load, or the contents beside the A4 sheet. */
export function ReportScreen(props: ReportScreenProps) {
  const { report, locked = false, loadError, onRetryLoad } = props;
  if (locked) return <MessagePane title={reportWords.locked} />;
  if (!report && loadError) return <MessagePane title={reportWords.loadFailed} body={loadError} onRetry={onRetryLoad} />;
  if (!report) return <LoadingReport />;
  return <LoadedReport {...props} report={report} />;
}

/** Lays out the contents beside the sheet once the report has arrived. */
function LoadedReport({
  report,
  projectName,
  versionNumber,
  job = IDLE,
  starting = false,
  startError,
  onWrite,
  sectionId,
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
  const actions = <ReportActions written={report.writtenAt !== undefined} stale={stale} writing={writing} onWrite={() => onWrite?.()} />;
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
    <div className={GRID}>
      <ReportContents sections={sections} actions={actions} />
      <ReportPaper sheet={sheet} job={job} startError={startError} />
    </div>
  );
}

/** Holds the two columns with still rows while the report loads. */
function LoadingReport() {
  return (
    <div className={GRID}>
      <Pane header={<h2 className="text-title text-ink">{reportWords.contents}</h2>}>
        <LoadingRows rows={5} />
      </Pane>
      <Pane header={<p className="text-meta text-ink-muted">{reportWords.preview}</p>}>
        <LoadingRows />
      </Pane>
    </div>
  );
}

/** One panel with a single message: the locked line, or why the report couldn't be read with Try again. */
function MessagePane({ title, body, onRetry }: { title: string; body?: string | null; onRetry?: () => void }) {
  const action = onRetry && (
    <Button variant="outline" onClick={onRetry}>
      {shellWords.tryAgain}
    </Button>
  );
  return (
    <Pane header={<h2 className="text-title text-ink">{stepNames.report}</h2>}>
      <EmptyState title={title} body={body ?? undefined} action={action} />
    </Pane>
  );
}
