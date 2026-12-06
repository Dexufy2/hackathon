import { useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { reportWords } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { ReportScreen } from './ReportScreen';
import { latestConfirmedNumber, newCallsCostUsd, statusLineOf } from './reportFormat';
import type { SummaryJob } from './summaryJobMemory';
import { useReport } from './useReport';
import { useSummaryJob } from './useSummaryJob';

// The Report step's route element: reads the open project from the shell, loads the report, runs the summary job, and
// hands all of it to ReportScreen. When the job ends, the report, the project and the spend are read again, so the new
// summary, the rail and "Spent so far" all update, and the top bar shows what the summary cost.

/** Draws the Report step for the open project; a new project starts afresh. */
export function ReportRoute() {
  const { project } = useProjectOutlet();
  return <ProjectReport key={project.id} />;
}

/** Wires the report, the summary job and the top bar to the Report screen. */
function ProjectReport() {
  const { project, reload, steps, setStatusLine, setRunCostUsd } = useProjectOutlet();
  const [searchParams] = useSearchParams();
  const sectionId = searchParams.get('section') ?? undefined;
  const locked = steps.report === 'locked';
  const { report, error, refresh } = useReport(project.id, !locked);

  const onEnd = useCallback(
    async (job: SummaryJob) => {
      const [answer] = await Promise.all([reload(), refresh()]);
      const cost = answer.ok ? newCallsCostUsd(answer.data, job.knownCallIds) : 0;
      if (cost > 0) setRunCostUsd(cost, reportWords.thisSummary);
    },
    [reload, refresh, setRunCostUsd],
  );
  const summary = useSummaryJob(project, onEnd);

  useEffect(() => setStatusLine(statusLineOf(project)), [project, setStatusLine]);

  return (
    <ReportScreen
      report={report ?? undefined}
      projectName={project.name}
      versionNumber={latestConfirmedNumber(project)}
      locked={locked}
      loadError={error}
      onRetryLoad={() => void refresh()}
      job={summary.job}
      starting={summary.starting}
      startError={summary.startError}
      onWrite={() => void summary.write()}
      sectionId={sectionId}
    />
  );
}
