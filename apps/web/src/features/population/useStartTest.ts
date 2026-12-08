import { useRef, useState } from 'react';
import type { ProjectResponse as Project, Result, StateCode } from '@civic/core';
import { populationWords, stateNames } from '@constants/copy';
import type { JobStarted } from '@domain/jobs';
import { choosePublicStates } from '@services/populationApi';
import { startTestRun } from '@services/runApi';
import { formatTestedAt, isUsageLimit, populationLocalWords } from './populationCopy';
import type { PopulationMode, StartView } from './populationTypes';

// Starts a test run from Population. For public data it first saves the chosen places (PUT /population/public); an own
// list was already saved by "Use this list". Then it starts the run, reloads the project so the shell knows Test is
// open, and hands the job id on. A failure keeps the server's words, except a usage or spending limit, which is said
// in neutral words; once the places are saved the project is reloaded even when the run can't start, so the rail
// matches what the project now holds. A second press while starting does nothing. It also says when the last test
// ran, and on whom, so the officer knows a new run replaces it.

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

/** Says when the last finished or stopped test ran and on whom, or undefined before the first. */
function testedBefore(project: Project): string | undefined {
  const last = project.runs.filter((run) => run.status !== 'running').at(-1);
  if (!last) return undefined;
  const population = project.population;
  const what = !population
    ? null
    : population.mode === 'public'
      ? population.states.length > 0 ? populationWords.placeList(population.states.map((code) => stateNames[code])) : null
      : populationLocalWords.ownListName(population.fileName);
  return populationLocalWords.testedBefore(formatTestedAt(last.startedAt), what);
}

/** What starting did: the run's start, and whether the project's population changed on the way. */
interface StartOutcome {
  started: Result<JobStarted>;
  placesSaved: boolean;
}

/** Saves the chosen places when testing public data, then starts the run; the first failure stops it. */
async function startRun(projectId: string, mode: PopulationMode, selected: StateCode[]): Promise<StartOutcome> {
  if (mode === 'public') {
    const chosen = await choosePublicStates(projectId, selected);
    if (!chosen.ok) return { started: chosen, placesSaved: false };
  }
  return { started: await startTestRun(projectId), placesSaved: mode === 'public' };
}

/** Holds Start simulation's state: busy while starting, the failure to show, and whether starting asks first. */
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
    const { started, placesSaved } = await startRun(project.id, mode, selected);
    if (!started.ok) {
      starting.current = false;
      setBusy(false);
      setError(isUsageLimit(started.error) ? populationLocalWords.cantStartNow : started.error);
      if (placesSaved) await reload();
      return;
    }
    await reload();
    onStarted(started.data.jobId);
  };

  return { busy, error, replacesSuite: replacesSuite(project), testedBefore: testedBefore(project), onStart: () => void start() };
}
