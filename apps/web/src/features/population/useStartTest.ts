import { useRef, useState } from 'react';
import type { Project, Result, StateCode } from '@civic/core';
import type { JobStarted } from '@domain/jobs';
import { choosePublicStates } from '@services/populationApi';
import { startTestRun } from '@services/runApi';
import type { PopulationMode, StartView } from './populationTypes';

// Starts a test run from Population. For public data it first saves the chosen places (PUT /population/public); an own
// list was already saved by "Use this list". Then it starts the run, which spends AI credit, reloads the project so the
// shell knows Test is open, and hands the job id on. Any failure, such as the AI budget being used up, keeps the
// server's words as they are. A second press while starting does nothing.

export interface StartTestInput {
  project: Project;
  mode: PopulationMode;
  selected: StateCode[];
  reload: () => Promise<Result<Project>>;
  /** Called once the run has started, with its job id, such as to open the Test step. */
  onStarted: (jobId: string) => void;
}

/** Says whether a new run would replace test citizens: the project already has a suite or a finished run. */
function replacesSuite(project: Project): boolean {
  return project.suite.length > 0 || project.runs.some((run) => run.status !== 'running');
}

/** Saves the chosen places when testing public data, then starts the run; the first failure stops it. */
async function startRun(projectId: string, mode: PopulationMode, selected: StateCode[]): Promise<Result<JobStarted>> {
  if (mode === 'public') {
    const chosen = await choosePublicStates(projectId, selected);
    if (!chosen.ok) return chosen;
  }
  return startTestRun(projectId);
}

/** Holds Start testing's state: busy while starting, the failure to show, and whether starting asks first. */
export function useStartTest({ project, mode, selected, reload, onStarted }: StartTestInput): StartView {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const starting = useRef(false);

  /** Starts the run once, then reloads the project and hands the job id on; on failure shows why and allows a retry. */
  const start = async () => {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    setError(null);
    const started = await startRun(project.id, mode, selected);
    if (!started.ok) {
      starting.current = false;
      setBusy(false);
      setError(started.error);
      return;
    }
    await reload();
    onStarted(started.data.jobId);
  };

  return { busy, error, replacesSuite: replacesSuite(project), onStart: () => void start() };
}
