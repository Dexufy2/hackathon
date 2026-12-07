import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { testRunWords, words } from '@constants/copy';
import type { ProjectOutletContext } from '@domain/projects';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { TestRunScreen } from './TestRunScreen';
import { useTestRunJob } from './useTestRunJob';

// The Test step's route element: reads the open project from the shell, follows its test run, fills the top bar's
// status line and run cost, and hands everything to TestRunScreen. While it asks the API which run is going, it shows
// the map's panel loading, so an older run never shows as the current one.

/** Shows the Test screen for the open project's latest test run. */
export function TestRunRoute() {
  const outlet = useProjectOutlet();
  // Keyed by project, so nothing followed or chosen for one project carries over to the next.
  return <ProjectTestRun key={outlet.project.id} {...outlet} />;
}

/** The Test step for one project. */
function ProjectTestRun({ project, reload, steps, setStatusLine, setRunCostUsd }: ProjectOutletContext) {
  const navigate = useNavigate();
  const job = useTestRunJob(project, reload);
  const { run, checking } = job;
  const version = checking ? undefined : run?.version;
  const costUsd = checking ? undefined : run?.costUsd;
  const locked = steps.test === 'locked';

  useEffect(() => {
    setStatusLine(version === undefined ? null : testRunWords.statusLine(version));
    setRunCostUsd(costUsd ?? null);
  }, [version, costUsd, setStatusLine, setRunCostUsd]);

  if (checking && !locked) return <CheckingRun />;
  return (
    <TestRunScreen
      locked={locked}
      events={job.events}
      live={job.live}
      run={run}
      citizens={project.suite}
      model={project.versions.find((candidate) => candidate.number === version)?.model}
      issues={project.issues}
      onStop={job.stop}
      stopping={job.stopping}
      stopError={job.stopError}
      onResume={job.resume}
      resuming={job.resuming}
      resumeError={job.resumeError}
      onSeeIssues={() => void navigate(`/projects/${encodeURIComponent(project.id)}/issues`)}
      onOpenReport={() => void navigate(`/projects/${encodeURIComponent(project.id)}/report`)}
    />
  );
}

/** The map's panel, loading, while the API is asked which run is going. */
function CheckingRun() {
  return (
    <Pane header={<h2 className="text-title text-ink">{words.situationsTested}</h2>}>
      <LoadingRows />
    </Pane>
  );
}
