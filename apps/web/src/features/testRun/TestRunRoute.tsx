import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { UnlockStepAction } from '@components/UnlockStepAction/UnlockStepAction';
import { words } from '@constants/copy';
import type { ProjectOutletContext } from '@domain/projects';
import { useProjectOutlet } from '@hooks/useProjectOutlet';
import { useScrollToTop } from '@hooks/useScrollToTop';
import { standingOf } from './runView';
import { overviewWords, progressWords } from './testRunCopy';
import { TestRunScreen } from './TestRunScreen';
import { useTestRunJob } from './useTestRunJob';
import { readableName } from '@utils/readableName';

// The Test step's route element: reads the open project from the shell, follows its test run, fills the top bar
// with the simulation title and policy version, and hands everything to TestRunScreen. A loading panel covers
// the initial request for the current run.

/** Shows the Test screen for the open project's latest test run. */
export function TestRunRoute() {
  const outlet = useProjectOutlet();
  // Keyed by project, so nothing followed or chosen for one project carries over to the next.
  return <ProjectTestRun key={outlet.project.id} {...outlet} />;
}

/** The Test step for one project. */
function ProjectTestRun({ project, reload, steps, setStatusLine, setScreenTitle }: ProjectOutletContext) {
  const navigate = useNavigate();
  const job = useTestRunJob(project, reload);
  const { run, checking } = job;
  const confirmed = project.versions.filter((candidate) => candidate.confirmedAt).at(-1)?.number;
  const version = checking ? undefined : (run?.version ?? (job.live ? confirmed : undefined));
  const locked = steps.test === 'locked';
  const phase = checking ? undefined : standingOf({ events: job.events, live: job.live, run }).phase;
  const running = phase === 'running';
  // The progress panel and the results each open at the top when one gives way to the other, not on every event.
  useScrollToTop(running);
  const title = phase === undefined || locked ? null : running ? progressWords.pageTitle : run ? overviewWords.pageTitle : null;
  const base = `/projects/${encodeURIComponent(project.id)}`;

  useEffect(() => {
    setStatusLine(version === undefined ? null : overviewWords.statusLine(readableName(project.name), version));
    setScreenTitle?.(title);
  }, [version, title, project.name, setStatusLine, setScreenTitle]);

  if (checking && !locked) return <CheckingRun />;
  return (
    <TestRunScreen
      locked={locked}
      unlockAction={<UnlockStepAction project={project} />}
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
      latestVersion={project.versions.at(-1)?.number}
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
