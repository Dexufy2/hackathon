import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { ProjectResponse as Project, Result, RunResponse as Run } from '@civic/core';
import type { JobEvent, JobStarted } from '@domain/jobs';
import { useJobEvents } from '@hooks/useJobEvents';
import { cancelJob } from '@services/jobApi';
import { findRunJob, startTestRun } from '@services/runApi';
import { recallRunJob, rememberRunJob } from './runJobMemory';
import { CONNECTION_LOST } from './runView';

// Follows the project's test run for the Test screen: the job's events while one is followed, the run to show, and
// the two things the officer can do to it, Stop and Resume. The job to follow is the one Population hands over in the
// history state when it starts a run, the one Resume starts, or, on arrival, the one the API says is running. The
// project is reloaded on arrival too, so the screen never decides from an older copy; until both answer, the screen is
// checking and shows nothing of the run. When the API can't be asked, a job this tab remembers stands in while the
// saved run is still running. Events mean the API has just saved the run, so the project is reloaded once they
// settle, and a saved run still running with no job streaming is reloaded every few seconds.

/** How often a saved run still marked running is reloaded while no job is streaming. */
const POLL_MS = 3000;
/** How long the job's events must pause before the project is reloaded: once for a replayed history, once a round live. */
const SETTLE_MS = 100;

export interface TestRunJob {
  /** The API is still being asked which run is going; nothing of the run should show yet. */
  checking: boolean;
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

const NOT_FOLLOWING: Followed = { jobId: null };

/** Follows the project's test run job, reloading the project as it saves, and offers Stop and Resume. */
export function useTestRunJob(project: Project, reload: () => Promise<Result<Project>>): TestRunJob {
  const latest = project.runs.at(-1);
  const handed = useHandedJob();
  const [{ jobId, replacedRunId }, setFollowed] = useState<Followed>(() => (handed ? follow(handed, latest) : NOT_FOLLOWING));
  const checking = useArrivalCheck({
    projectId: project.id,
    skip: handed !== null,
    reload,
    onAnswer: (found, reloaded) => {
      if (found.ok && found.data === null) rememberRunJob(project.id, null);
      const latestNow = reloaded.ok ? reloaded.data.runs.at(-1) : latest;
      setFollowed((current) => (current.jobId !== null ? current : arrivalFollow(project.id, found, latestNow)));
    },
  });
  const { events, status, last } = useJobEvents(jobId);
  const run = jobId !== null && latest?.id === replacedRunId ? undefined : latest;
  useRememberJob(project.id, jobId, last);
  useReloadAfterEvents(events.length, reload);
  usePollWhileRunning(!checking && latest?.status === 'running' && status !== 'running', reload);
  const stopping = useStopping(jobId, status === 'running');
  const resuming = useResume({ projectId: project.id, reload, onStarted: (newJobId) => setFollowed(follow(newJobId, latest)) });
  return {
    checking,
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

/** The job to follow once the API has answered on arrival: the one it names, else, when it couldn't be asked, one this
 * tab remembers while the saved run is still running. */
function arrivalFollow(projectId: string, found: Result<JobStarted | null>, latest: Run | undefined): Followed {
  if (found.ok) return found.data ? follow(found.data.jobId, latest) : NOT_FOLLOWING;
  const remembered = latest?.status === 'running' ? recallRunJob(projectId) : null;
  return remembered ? follow(remembered, latest) : NOT_FOLLOWING;
}

interface ArrivalInput {
  projectId: string;
  /** Nothing to ask: another step handed the job over. */
  skip: boolean;
  reload: () => Promise<Result<Project>>;
  onAnswer: (found: Result<JobStarted | null>, reloaded: Result<Project>) => void;
}

/** On arrival, asks the API which test run is going and reloads the project, then hands on both answers; true until
 * they are in. An answer that comes after the screen has gone is dropped. */
function useArrivalCheck({ projectId, skip, reload, onAnswer }: ArrivalInput): boolean {
  const [checking, setChecking] = useState(!skip);
  const answer = useEffectEvent(onAnswer);
  useEffect(() => {
    if (!checking) return;
    let gone = false;
    void Promise.all([findRunJob(projectId), reload()]).then(([found, reloaded]) => {
      if (gone) return;
      answer(found, reloaded);
      setChecking(false);
    });
    return () => {
      gone = true;
    };
  }, [checking, projectId, reload]);
  return checking;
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

/** Keeps the followed job in this tab's memory until it ends; a lost connection is not an end, as the job may run on. */
function useRememberJob(projectId: string, jobId: string | null, last: JobEvent | undefined): void {
  const ended = last?.type === 'done' || (last?.type === 'failed' && last.kind !== CONNECTION_LOST);
  useEffect(() => {
    if (jobId !== null) rememberRunJob(projectId, ended ? null : jobId);
  }, [projectId, jobId, ended]);
}

/** Reloads the project once the job's events pause; the API saves the run before each one. */
function useReloadAfterEvents(count: number, reload: () => Promise<Result<Project>>): void {
  useEffect(() => {
    if (count === 0) return;
    const timer = window.setTimeout(() => void reload(), SETTLE_MS);
    return () => window.clearTimeout(timer);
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
    // Remembered here rather than after the next render, so an officer who left before the answer still finds the job.
    rememberRunJob(projectId, started.data.jobId);
    onStarted(started.data.jobId);
    void reload();
  };
  return { resume: () => void resume(), busy, error };
}
