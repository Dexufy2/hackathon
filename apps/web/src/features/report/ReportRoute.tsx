import { useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { ReportScreen } from './ReportScreen';
import { latestConfirmedNumber, statusLineOf } from './reportFormat';
import { useReport } from './useReport';
import { useSummaryJob } from './useSummaryJob';
import { readableName } from '@utils/readableName';

// The Report step's route element: reads the open project from the shell, loads the report, runs the summary job, and
// refreshes the report and project when the job ends.

/** Draws the Report step for the open project; a new project starts afresh. */
export function ReportRoute() {
  const { project } = useProjectOutlet();
  return <ProjectReport key={project.id} />;
}

/** Wires the report, the summary job and the top bar to the Report screen. */
function ProjectReport() {
  const { project, reload, steps, setStatusLine } = useProjectOutlet();
  const [searchParams] = useSearchParams();
  const sectionId = searchParams.get('section') ?? undefined;
  const locked = steps.report === 'locked';
  const { report, error, refresh } = useReport(project.id, !locked);

  const onEnd = useCallback(
    async () => {
      await Promise.all([reload(), refresh()]);
    },
    [reload, refresh],
  );
  const summary = useSummaryJob(project, onEnd);

  useEffect(() => setStatusLine(statusLineOf(project)), [project, setStatusLine]);

  return (
    <ReportScreen
      report={report ?? undefined}
      projectName={readableName(project.name)}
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
