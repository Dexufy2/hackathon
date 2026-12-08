import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { words } from '@constants/copy';
import type { ProjectOutletContext } from '@domain/projects';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { standingOf } from './runView';
import { overviewWords, progressWords } from './testRunCopy';
import { TestRunScreen } from './TestRunScreen';
import { useTestRunJob } from './useTestRunJob';

// The Test step's route element: reads the open project from the shell, follows its test run, fills the top bar
// (the title says what the simulation is doing, the status line names the policy and version, and the run cost shows
// only while a simulation runs; afterwards it lives in Run details), and hands everything to TestRunScreen. While it
// asks the API which run is going, it shows a loading panel, so an older run never shows as the current one.

/** Shows the Test screen for the open project's latest test run. */
export function TestRunRoute() {
  const outlet = useProjectOutlet();
  // Keyed by project, so nothing followed or chosen for one project carries over to the next.
  return <ProjectTestRun key={outlet.project.id} {...outlet} />;
}

/** The Test step for one project. */
function ProjectTestRun({ project, reload, steps, setStatusLine, setRunCostUsd, setScreenTitle }: ProjectOutletContext) {
  const navigate = useNavigate();
  const job = useTestRunJob(project, reload);
  const { run, checking } = job;
  const confirmed = project.versions.filter((candidate) => candidate.confirmedAt).at(-1)?.number;
  const version = checking ? undefined : (run?.version ?? (job.live ? confirmed : undefined));
  const locked = steps.test === 'locked';
  const phase = checking ? undefined : standingOf({ events: job.events, live: job.live, run }).phase;
  const running = phase === 'running';
  const costUsd = running && run?.status === 'running' ? run.costUsd : undefined;
  const title = phase === undefined || locked ? null : running ? progressWords.pageTitle : run ? overviewWords.pageTitle : null;
  const base = `/projects/${encodeURIComponent(project.id)}`;

  useEffect(() => {
    setStatusLine(version === undefined ? null : overviewWords.statusLine(project.name, version));
    setRunCostUsd(costUsd ?? null);
    setScreenTitle?.(title);
  }, [version, costUsd, title, project.name, setStatusLine, setRunCostUsd, setScreenTitle]);

  if (checking && !locked) return <CheckingRun />;
  return (
    <TestRunScreen
      locked={locked}
      events={job.events}
      live={job.live}
      run={run}
      citizens={project.suite}
      model={project.versions.find((candidate) => candidate.number === (run?.version ?? confirmed))?.model}
      issues={project.issues}
      population={project.population}
      aiLog={project.aiLog}
      runs={project.runs}
      version={confirmed}
      onStop={job.stop}
      stopping={job.stopping}
      stopError={job.stopError}
      onResume={job.resume}
      resuming={job.resuming}
      resumeError={job.resumeError}
      onSeeIssues={() => void navigate(`${base}/issues`)}
      onOpenIssue={(issueId) => void navigate(`${base}/issues/${encodeURIComponent(issueId)}`)}
      onOpenReport={() => void navigate(`${base}/report`)}
      onOpenPopulation={() => void navigate(`${base}/population`)}
    />
  );
}

/** A loading panel while the API is asked which run is going. */
function CheckingRun() {
  return (
    <Pane header={<h2 className="text-title text-ink">{words.situationsTested}</h2>}>
      <LoadingRows />
    </Pane>
  );
}
