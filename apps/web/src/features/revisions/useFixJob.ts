import { useCallback, useEffect, useRef, useState } from 'react';
import type { FixSuggestion, Project, Result } from '@civic/core';
import { refineWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import { useJobEvents } from '@hooks/useJobEvents';
import { startFix } from '@services/issueApi';
import { forgetJob, recallJob, rememberJob, type RememberedJob } from './jobMemory';
import { newCallsCost } from './refineFacts';
import type { SuggestionView } from './SuggestionSlot';

// "Suggest a wording": the fix job for one issue. It starts the job (AI credit, reasoning tier), follows it, and gives
// the suggestion it returns, or the one the API kept from an earlier press. A used-up AI budget is shown in the API's
// own words, since they say how to raise the limit; any other failure, including a refusal to start, is worded for the
// officer. Once the job ends, the project is reloaded so the top bar can show what the suggestion cost.

interface FixJobOptions {
  project: Project;
  issueId: string;
  clauseId: string;
  /** The suggestion the API kept for this issue, if any. */
  stored?: FixSuggestion;
  reload: () => Promise<Result<Project>>;
  onCost: (usd: number) => void;
}

export interface FixJobState {
  view: SuggestionView;
  start: () => void;
  dismiss: () => void;
}

/** Runs the fix job for one issue and gives what the suggestion slot shows. */
export function useFixJob({ project, issueId, clauseId, stored, reload, onCost }: FixJobOptions): FixJobState {
  const projectId = project.id;
  const [job, setJob] = useState<RememberedJob | null>(() => {
    const remembered = recallJob('suggest', projectId);
    return remembered?.about === issueId ? remembered : null;
  });
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string>();
  const [dismissedAt, setDismissedAt] = useState<string>();
  const { status, last } = useJobEvents(job?.jobId ?? null);
  const endedJobId = useRef<string | null>(null);

  // Once the job ends, either way, reload the project: its AI calls are logged, so the cost can be shown.
  useEffect(() => {
    if (!job || (status !== 'done' && status !== 'failed') || endedJobId.current === job.jobId) return;
    endedJobId.current = job.jobId;
    forgetJob('suggest', projectId);
    void reload().then((answer) => {
      if (answer.ok) onCost(newCallsCost(answer.data, job.known ?? []));
    });
  }, [job, status, projectId, reload, onCost]);

  /** Asks the API to start the fix job for the issue, and follows it. */
  const start = useCallback(async () => {
    setStarting(true);
    setStartError(undefined);
    const started = await startFix(projectId, issueId);
    setStarting(false);
    if (!started.ok) {
      setStartError(started.kind === 'budget' ? started.error : refineWords.suggestFailed(started.error));
      return;
    }
    const next = { jobId: started.data.jobId, about: issueId, known: project.aiLog.map((call) => call.id) };
    rememberJob('suggest', projectId, next);
    setJob(next);
  }, [projectId, issueId, project.aiLog]);

  const running = starting || status === 'running';
  const current = (status === 'done' ? suggestionOf(last, issueId) : undefined) ?? (status === 'running' ? undefined : stored);
  const visible = current && current.clauseId === clauseId && current.at !== dismissedAt ? current : undefined;

  return {
    view: viewOf({ running, startError, failed: status === 'failed' ? last : undefined, visible }),
    start: () => {
      if (!running) void start();
    },
    dismiss: () => setDismissedAt(visible?.at),
  };
}

interface ViewFacts {
  running: boolean;
  startError?: string;
  failed?: JobEvent;
  visible?: FixSuggestion;
}

/** Picks what the slot shows: the running line, a failure, the suggestion, or nothing. */
function viewOf({ running, startError, failed, visible }: ViewFacts): SuggestionView {
  if (running) return { status: 'running' };
  if (startError) return { status: 'failed', error: startError };
  if (failed?.type === 'failed') {
    return { status: 'failed', error: failed.kind === 'budget' ? failed.message : refineWords.suggestFailed(failed.message) };
  }
  return visible ? { status: 'shown', suggestion: visible } : { status: 'idle' };
}

/** Reads the FixSuggestion from the job's done event, when it is one for this issue. */
function suggestionOf(last: JobEvent | undefined, issueId: string): FixSuggestion | undefined {
  if (last?.type !== 'done' || typeof last.data !== 'object' || last.data === null) return undefined;
  const data = last.data as Partial<FixSuggestion>;
  const complete = typeof data.newText === 'string' && typeof data.clauseId === 'string' && typeof data.at === 'string';
  return complete && data.issueId === issueId ? (data as FixSuggestion) : undefined;
}
