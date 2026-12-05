import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { Project, Result, Run } from '@civic/core';
import type { JobEvent } from '@domain/jobs';
import { useJobEvents } from '@hooks/useJobEvents';
import { cancelJob } from '@services/jobApi';
import { startTestRun } from '@services/runApi';
import { recallRunJob, rememberRunJob } from './runJobMemory';

// Follows the project's test run for the Test screen: the job's events while one is followed, the run to show, and
// the two things the officer can do to it, Stop and Resume. Each event means the API has just saved the run, so the
// project is reloaded to bring its citizens, journeys and cost. The job to follow is the one Population hands over in
// the history state when it starts a run, the one Resume starts, or the one this tab remembers from an earlier visit.
//
// TEMPORARY: the API has no route that finds a project's running test job, so a run whose job this tab never saw (one
// started in another tab, say) is followed by reloading the project every few seconds instead, with no Stop. See
// task-19-report.md.

/** How often a saved run still marked running is reloaded when its job can't be followed. */
const POLL_MS = 3000;

export interface TestRunJob {
  events: JobEvent[];
  /** A job is being followed, even before its first event. */
  live: boolean;
  /** The run to show: the latest saved one, hidden while a new job has yet to save its run. */
  run?: Run;
  /** Given only when the followed job can be stopped. */
  stop?: () => void;
  stopping: boolean;
  stopError?: string;
  resume: () => void;
  resuming: boolean;
  resumeError?: string;
}

/** The job being followed, and the earlier run kept off screen until that job saves its own. */
interface Followed {
  jobId: string | null;
  replacedRunId?: string;
}

/** Follows the project's test run job, reloading the project as it saves, and offers Stop and Resume. */
export function useTestRunJob(project: Project, reload: () => Promise<Result<Project>>): TestRunJob {
  const latest = project.runs.at(-1);
  const handed = useHandedJob();
  const [{ jobId, replacedRunId }, setFollowed] = useState(() => firstFollowed(project.id, latest, handed));
  const { events, status } = useJobEvents(jobId);
  const run = jobId !== null && latest?.id === replacedRunId ? undefined : latest;
  useRememberJob(project.id, jobId, status === 'done' || status === 'failed');
  useReloadOnEachEvent(events.length, reload);
  usePollWhileRunning(jobId === null && latest?.status === 'running', reload);
  const stopping = useStopping(jobId, status === 'running');
  const resuming = useResume({ projectId: project.id, reload, onStarted: (newJobId) => setFollowed(follow(newJobId, latest)) });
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

/** Follows a job; the latest run stays off screen until the job saves its own, unless it is already that running run. */
function follow(jobId: string, latest: Run | undefined): Followed {
  return { jobId, replacedRunId: latest?.status === 'running' ? undefined : latest?.id };
}

/** The job to follow on arrival: one handed over by another step, else one this tab remembers while the run runs. */
function firstFollowed(projectId: string, latest: Run | undefined, handed: string | null): Followed {
  if (handed) return follow(handed, latest);
  const remembered = latest?.status === 'running' ? recallRunJob(projectId) : null;
  return remembered ? follow(remembered, latest) : { jobId: null };
}

/** Reads the job id another step handed over in the history state, then clears it so a page reload can't replay it. */
function useHandedJob(): string | null {
  const location = useLocation();
  const navigate = useNavigate();
  const handed = handedJobId(location.state);
  useEffect(() => {
    if (handed) void navigate(location.pathname, { replace: true });
  }, [handed, location.pathname, navigate]);
  return handed;
}

/** The job id in a history state such as Population's { jobId }, or null. */
function handedJobId(state: unknown): string | null {
  const jobId = (state as { jobId?: unknown } | null)?.jobId;
  return typeof jobId === 'string' ? jobId : null;
}

/** Keeps the followed job in this tab's memory while it runs, and forgets it once it has ended. */
function useRememberJob(projectId: string, jobId: string | null, ended: boolean): void {
  useEffect(() => {
    if (jobId !== null) rememberRunJob(projectId, ended ? null : jobId);
  }, [projectId, jobId, ended]);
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
  reload: () => Promise<Result<Project>>;
  onStarted: (jobId: string) => void;
}

/** Starts a new run and hands back its job; a refusal is kept in the API's own words. */
function useResume({ projectId, reload, onStarted }: ResumeInput) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const resume = async () => {
    setBusy(true);
    setError(undefined);
    const started = await startTestRun(projectId);
    setBusy(false);
    if (!started.ok) return setError(started.error);
    onStarted(started.data.jobId);
    void reload();
  };
  return { resume: () => void resume(), busy, error };
}
