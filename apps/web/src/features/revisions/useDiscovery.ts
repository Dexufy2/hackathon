import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project, Result } from '@civic/core';
import { retestWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import { useJobEvents } from '@hooks/useJobEvents';
import { cancelJob } from '@services/jobApi';
import { startDiscovery } from '@services/runApi';
import { forgetJob, recallJob, rememberJob, type RememberedJob } from './jobMemory';
import { newCallsCost } from './refineFacts';
import type { DiscoveryState } from './DiscoveryBar';

// "Look for new issues": the discovery job on the retested version. It starts the job, follows its events, stops it on
// request, and once it ends reloads the project: when done, to say how many new issues it found and what the search
// cost; when it failed or was stopped, to show what its AI calls cost anyway (the API saves that spend). The API's
// refusals (to start, or a used-up AI budget) are kept word for word for the screen to show.

interface DiscoveryOptions {
  project: Project;
  /** The latest confirmed version, the only one the API searches. */
  version: number;
  reload: () => Promise<Result<Project>>;
  /** Called with the finished search's cost, for the top bar. */
  onCost: (usd: number) => void;
}

/** What the finished search added, said once the project is reloaded. */
interface Finished { jobId: string; text: string }

/** Runs the discovery job for a project and gives what the Retest screen's action bar shows. */
export function useDiscovery({ project, version, reload, onCost }: DiscoveryOptions): DiscoveryState {
  const projectId = project.id;
  const [job, setJob] = useState<RememberedJob | null>(() => recallJob('discovery', projectId) ?? null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();
  const [stoppingJobId, setStoppingJobId] = useState<string | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  const { status, last } = useJobEvents(job?.jobId ?? null);
  const endedJobId = useRef<string | null>(null);

  // Once the job ends, reload the project: a finished search says what it added and its run's cost; a failed or
  // stopped one adds no run, but its AI calls were logged, so their cost still shows.
  useEffect(() => {
    if (!job || (status !== 'done' && status !== 'failed') || endedJobId.current === job.jobId) return;
    endedJobId.current = job.jobId;
    forgetJob('discovery', projectId);
    const runId = status === 'done' ? runIdOf(last) : undefined;
    void reload().then((answer) => {
      if (!answer.ok) return;
      if (status === 'failed') {
        onCost(newCallsCost(answer.data, job.knownCalls ?? []));
        return;
      }
      setFinished({ jobId: job.jobId, text: foundText(answer.data, job.known ?? []) });
      const run = answer.data.runs.find((candidate) => candidate.id === runId);
      if (run) onCost(run.costUsd);
    });
  }, [job, status, last, projectId, reload, onCost]);

  /** Asks the API to start the search on the version, noting the issues and AI calls there were before it. */
  const start = useCallback(async () => {
    setStarting(true);
    setError(undefined);
    const started = await startDiscovery(projectId, version);
    setStarting(false);
    if (!started.ok) {
      setError(started.error);
      return;
    }
    const next = { jobId: started.data.jobId, known: project.issues.map((issue) => issue.id), knownCalls: project.aiLog.map((call) => call.id) };
    rememberJob('discovery', projectId, next);
    setJob(next);
  }, [projectId, version, project.issues, project.aiLog]);

  /** Asks the API to cancel the search; a refusal is said, and the search keeps going. */
  const stop = useCallback(async (jobId: string) => {
    setStoppingJobId(jobId);
    const answer = await cancelJob(jobId);
    if (answer.ok) return;
    setStoppingJobId(null);
    setError(retestWords.lookStopFailed(answer.error));
  }, []);

  const running = starting || status === 'running';
  return {
    status: starting ? 'running' : status,
    last: starting ? undefined : last,
    stopping: status === 'running' && job !== null && stoppingJobId === job.jobId,
    doneText: finished && finished.jobId === job?.jobId ? finished.text : undefined,
    startError: error,
    onStart: () => {
      if (!running) void start();
    },
    onStop: () => {
      if (!starting && job) void stop(job.jobId);
    },
  };
}

/** Says how many issues the reloaded project has that it did not have when the search started. */
function foundText(project: Project, known: string[]): string {
  const before = new Set(known);
  const found = project.issues.filter((issue) => !before.has(issue.id)).length;
  return found > 0 ? retestWords.lookFound(found) : retestWords.lookNone;
}

/** Reads the saved run's id from the done event, as in { runId: "run-4" }. */
function runIdOf(last: JobEvent | undefined): string | undefined {
  if (last?.type !== 'done' || typeof last.data !== 'object' || last.data === null) return undefined;
  const runId = (last.data as { runId?: unknown }).runId;
  return typeof runId === 'string' ? runId : undefined;
}
