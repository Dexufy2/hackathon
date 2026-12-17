import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectResponse as Project, ReportLanguage } from '@civic/core';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { useJobEvents } from '@hooks/useJobEvents';
import { startReport } from '@services/reportApi';
import { forgetSummaryJob, recallSummaryJob, rememberSummaryJob, type SummaryJob } from './summaryJobMemory';

// The job that writes the report's AI summary: starting it, following its events, and saying once when it ends. The
// API's refusal to start ("Run the tests first.", "Wait for the test run to finish.") is kept word for word. A job
// started earlier while the app was open is picked up again, so leaving the screen mid-job loses nothing.

export interface SummaryJobState {
  job: { status: JobStatus; last?: JobEvent };
  /** The request to start the job is on its way. */
  starting: boolean;
  /** Why the API refused to start the job, as it said it. */
  startError: string | null;
  write: () => Promise<void>;
}

/** Runs the summary job for a project, writing in the report's language, and calls onEnd once, when it is done or has
 * failed. */
export function useSummaryJob(project: Project, onEnd: () => void, language: ReportLanguage = 'en'): SummaryJobState {
  const projectId = project.id;
  const [job, setJob] = useState<SummaryJob | null>(() => recallSummaryJob(projectId) ?? null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const { status, last } = useJobEvents(job?.jobId ?? null);
  const endedJobId = useRef<string | null>(null);

  useEffect(() => {
    if (!job || (status !== 'done' && status !== 'failed')) return;
    if (endedJobId.current === job.jobId) return;
    endedJobId.current = job.jobId;
    forgetSummaryJob(projectId);
    onEnd();
  }, [job, status, projectId, onEnd]);

  const write = useCallback(async () => {
    setStarting(true);
    setStartError(null);
    const started = await startReport(projectId, language);
    setStarting(false);
    if (!started.ok) {
      setStartError(started.error);
      return;
    }
    const next = { jobId: started.data.jobId };
    rememberSummaryJob(projectId, next);
    setJob(next);
  }, [projectId, language]);

  return { job: { status, last }, starting, startError, write };
}
