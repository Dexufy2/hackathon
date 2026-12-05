import { useCallback, useEffect, useState } from 'react';
import type { Project, Result, Run } from '@civic/core';
import type { JobEvent } from '@domain/jobs';
import { useJobEvents } from '@hooks/useJobEvents';
import { cancelJob } from '@services/jobApi';
import { startTestRun } from '@services/runApi';

// Follows the project's test run for the Test screen: the job's events while one is followed, the run to show, and
// the two things the officer can do to it, Stop and Resume. Each event means the API has just saved the run, so the
// project is reloaded to bring its citizens, journeys and cost.
//
// TEMPORARY: the API has no way yet to find the job of a run started elsewhere (Population's "Start testing"), so only
// a run started here by Resume is followed live and can be stopped. A saved run still marked running is followed by
// reloading the project every few seconds instead. See task-19-report.md, NEEDS_CONTEXT.

/** How often a saved run still marked running is reloaded when its job can't be followed. */
const POLL_MS = 3000;

export interface TestRunJob {
  events: JobEvent[];
  /** A job is being followed, even before its first event. */
  live: boolean;
  /** The run to show: the latest saved one, hidden while a Resume's new run has yet to be saved. */
  run?: Run;
  /** Given only when the followed job can be stopped. */
  stop?: () => void;
  stopping: boolean;
  stopError?: string;
  resume: () => void;
  resuming: boolean;
  resumeError?: string;
}

/** Follows the project's test run job, reloading the project as it saves, and offers Stop and Resume. */
export function useTestRunJob(project: Project, reload: () => Promise<Result<Project>>): TestRunJob {
  const [jobId, setJobId] = useState<string | null>(null);
  // The run a Resume replaces stays hidden until the new run is saved, so its old stop reason never shows as current.
  const [replacedRunId, setReplacedRunId] = useState<string | undefined>();
  const { events, status } = useJobEvents(jobId);
  const latest = project.runs.at(-1);
  const run = jobId !== null && latest?.id === replacedRunId ? undefined : latest;
  useReloadOnEachEvent(events.length, reload);
  usePollWhileRunning(jobId === null && latest?.status === 'running', reload);
  const stopping = useStopping(jobId, status === 'running');
  const resuming = useResume({
    projectId: project.id,
    latestRunId: latest?.id,
    reload,
    onStarted: (newJobId, replaced) => {
      setReplacedRunId(replaced);
      setJobId(newJobId);
    },
  });
  return {
    events,
    live: jobId !== null,
    run,
    stop: jobId !== null ? stopping.stop : undefined,
    stopping: stopping.busy,
    stopError: stopping.error,
    resume: resuming.resume,
    resuming: resuming.busy,
    resumeError: resuming.error,
  };
}

/** Reloads the project after every event the job sends; the API saves the run before each one. */
function useReloadOnEachEvent(count: number, reload: () => Promise<Result<Project>>): void {
  useEffect(() => {
    if (count > 0) void reload();
  }, [count, reload]);
}

/** Reloads the project every few seconds while on is true. */
function usePollWhileRunning(on: boolean, reload: () => Promise<Result<Project>>): void {
  useEffect(() => {
    if (!on) return;
    const timer = window.setInterval(() => void reload(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [on, reload]);
}

/** Asks the followed job to stop; busy from the request until the job stops running, and false again if it fails. */
function useStopping(jobId: string | null, running: boolean) {
  const [askedJobId, setAskedJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();
  const stop = useCallback(async () => {
    if (jobId === null) return;
    setAskedJobId(jobId);
    setError(undefined);
    const answer = await cancelJob(jobId);
    if (answer.ok) return;
    setAskedJobId(null);
    setError(answer.error);
  }, [jobId]);
  return { stop: () => void stop(), busy: askedJobId !== null && askedJobId === jobId && running, error };
}

interface ResumeInput {
  projectId: string;
  /** The run the new one replaces on screen. */
  latestRunId: string | undefined;
  reload: () => Promise<Result<Project>>;
  onStarted: (jobId: string, replacedRunId: string | undefined) => void;
}

/** Starts a new run and hands back its job; a refusal is kept in the API's own words. */
function useResume({ projectId, latestRunId, reload, onStarted }: ResumeInput) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const resume = async () => {
    setBusy(true);
    setError(undefined);
    const started = await startTestRun(projectId);
    setBusy(false);
    if (!started.ok) return setError(started.error);
    onStarted(started.data.jobId, latestRunId);
    void reload();
  };
  return { resume: () => void resume(), busy, error };
}
