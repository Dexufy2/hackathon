import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { testRunWords } from '@constants/copy';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { TestRunScreen } from './TestRunScreen';
import { useTestRunJob } from './useTestRunJob';

// The Test step's route element: reads the open project from the shell, follows its test run, fills the top bar's
// status line and run cost, and hands everything to TestRunScreen.

/** Shows the Test screen for the open project's latest test run. */
export function TestRunRoute() {
  const { project, reload, steps, setStatusLine, setRunCostUsd } = useProjectOutlet();
  const navigate = useNavigate();
  const job = useTestRunJob(project, reload);
  const { run } = job;
  const version = run?.version;
  const costUsd = run?.costUsd;

  useEffect(() => {
    setStatusLine(version === undefined ? null : testRunWords.statusLine(version));
    setRunCostUsd(costUsd ?? null);
  }, [version, costUsd, setStatusLine, setRunCostUsd]);

  return (
    <TestRunScreen
      locked={steps.test === 'locked'}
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
    />
  );
}
