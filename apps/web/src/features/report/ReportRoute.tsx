import { useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { stepNames } from '@constants/copy';
import { UnlockStepAction } from '@components/UnlockStepAction/UnlockStepAction';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import type { ReportLanguage } from '@civic/core';
import { ReportScreen } from './ReportScreen';
import { latestConfirmedNumber, statusLineOf } from './reportFormat';
import { languageFromParam } from './reportLanguage';
import { useReport } from './useReport';
import { useSummaryJob } from './useSummaryJob';
import { readableName } from '@utils/readableName';

// The Report step's route element: reads the open project from the shell, loads the report, runs the summary job, and
// refreshes the report and project when the job ends. The pinned bar's way back goes to the latest step before the
// report that is open: Results after a retest, else Issues, else Test. The report's language lives in the address
// (?lang=ms for Bahasa Malaysia), so it stays when the officer prints, reloads or comes back to the step.

/** The steps the report's way back may go to, latest first. */
const BACK_STEPS = ['retest', 'issues', 'test'] as const;

/** Draws the Report step for the open project; a new project starts afresh. */
export function ReportRoute() {
  const { project } = useProjectOutlet();
  return <ProjectReport key={project.id} />;
}

/** Wires the report, the summary job and the top bar to the Report screen. */
function ProjectReport() {
  const { project, reload, steps, setStatusLine } = useProjectOutlet();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const sectionId = searchParams.get('section') ?? undefined;
  const language = languageFromParam(searchParams.get('lang'));
  const locked = steps.report === 'locked';
  const { report, error, refresh } = useReport(project.id, !locked, language);

  const onEnd = useCallback(
    async () => {
      await Promise.all([reload(), refresh()]);
    },
    [reload, refresh],
  );
  const summary = useSummaryJob(project, onEnd, language);
  const changeLanguage = useCallback(
    (next: ReportLanguage) => {
      setSearchParams((current) => {
        const params = new URLSearchParams(current);
        if (next === 'en') params.delete('lang');
        else params.set('lang', next);
        return params;
      }, { replace: true });
    },
    [setSearchParams],
  );

  useEffect(() => setStatusLine(statusLineOf(project)), [project, setStatusLine]);
  const backStep = BACK_STEPS.find((step) => steps[step] !== 'locked') ?? 'test';

  return (
    <ReportScreen
      report={report ?? undefined}
      projectName={readableName(project.name)}
      versionNumber={latestConfirmedNumber(project)}
      back={{ stepName: stepNames[backStep], onBack: () => void navigate(`/projects/${project.id}/${backStep}`) }}
      locked={locked}
      unlockAction={<UnlockStepAction project={project} />}
      loadError={error}
      onRetryLoad={() => void refresh()}
      job={summary.job}
      starting={summary.starting}
      startError={summary.startError}
      onWrite={() => void summary.write()}
      sectionId={sectionId}
      language={language}
      onLanguageChange={changeLanguage}
    />
  );
}
