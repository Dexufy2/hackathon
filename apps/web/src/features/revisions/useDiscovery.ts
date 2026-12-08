import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectResponse as Project, Result } from '@civic/core';
import { retestWords } from '@constants/copy';
import { useJobEvents } from '@hooks/useJobEvents';
import { cancelJob } from '@services/jobApi';
import { startDiscovery } from '@services/runApi';
import { forgetJob, recallJob, rememberJob, type RememberedJob } from './jobMemory';
import type { DiscoveryState } from './DiscoveryBar';

// "Look for new issues": the discovery job on the retested version. It starts the job, follows its events, stops it on
// request, and reloads the project to count the new issues when the search finishes.

interface DiscoveryOptions {
  project: Project;
  /** The latest confirmed version, the only one the API searches. */
  version: number;
  reload: () => Promise<Result<Project>>;
}

/** What the finished search added, said once the project is reloaded. */
interface Finished { jobId: string; text: string }

/** Runs the discovery job for a project and gives what the Retest screen's action bar shows. */
export function useDiscovery({ project, version, reload }: DiscoveryOptions): DiscoveryState {
  const projectId = project.id;
  const [job, setJob] = useState<RememberedJob | null>(() => recallJob('discovery', projectId) ?? null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string>();
  const [stoppingJobId, setStoppingJobId] = useState<string | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  const { status, last } = useJobEvents(job?.jobId ?? null);
  const endedJobId = useRef<string | null>(null);

  useEffect(() => {
    if (!job || (status !== 'done' && status !== 'failed') || endedJobId.current === job.jobId) return;
    endedJobId.current = job.jobId;
    forgetJob('discovery', projectId);
    void reload().then((answer) => {
      if (!answer.ok || status === 'failed') return;
      setFinished({ jobId: job.jobId, text: foundText(answer.data, job.known ?? []) });
    });
  }, [job, status, projectId, reload]);

  /** Asks the API to start the search on the version, noting the issues there were before it. */
  const start = useCallback(async () => {
    setStarting(true);
    setError(undefined);
    const started = await startDiscovery(projectId, version);
    setStarting(false);
    if (!started.ok) {
      setError(started.error);
      return;
    }
    const next = { jobId: started.data.jobId, known: project.issues.map((issue) => issue.id) };
    rememberJob('discovery', projectId, next);
    setJob(next);
  }, [projectId, version, project.issues]);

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
