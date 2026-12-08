import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project, Result } from '@civic/core';
import type { JobEvent } from '@domain/jobs';
import type { ApprovalDone, ApprovalStage, ApproveInput } from '@domain/revisions';
import { useJobEvents } from '@hooks/useJobEvents';
import { approveAmendments, startAmendments } from '@services/revisionApi';
import { forgetJob, recallJob, rememberJob, type RememberedJob } from './jobMemory';
import { newCallsCost } from './refineFacts';
import { draftWords, verifyWords } from './revisionsCopy';

// The two jobs of the batch remediation loop, as Refine follows them. "amend" asks the AI once for coordinated
// amendments and ends with the draft saved on the project. "approve" saves the approved amendments as the next version,
// checks its rules, confirms it and retests it, reporting each stage as it starts; once it is done Results opens by
// itself. Each job is remembered while the app is open, so coming back to Refine picks its stream up again. A used-up
// AI budget is shown in the API's own words, since they say how to raise the limit.

interface BatchFlowOptions {
  project: Project;
  reload: () => Promise<Result<Project>>;
  /** Called with what an AI step cost and its label, for the top bar. */
  onCost: (usd: number, label: string) => void;
  /** Called once the approved version is retested, to open Results. */
  onVerified: () => void;
}

export interface AmendState {
  running: boolean;
  /** How many issues the running draft is for. */
  issueCount?: number;
  error?: string;
  start: (issueIds: string[]) => void;
}

export interface ApproveState {
  /** The verification screen shows: the job runs, or it just finished and Results is opening. */
  active: boolean;
  /** The stage that started last; earlier stages are done. */
  stage?: ApprovalStage;
  /** The job's latest progress line. */
  message?: string;
  /** The version being made. */
  version: number;
  /** The retest is done and Results is opening. */
  finished: boolean;
  error?: string;
  start: (input: ApproveInput) => void;
  dismiss: () => void;
}

export interface BatchFlow { amend: AmendState; approve: ApproveState }

const STAGES: readonly ApprovalStage[] = ['save', 'validate', 'replay', 'issues', 'regressions', 'impact'];

/** Reads the stage a progress event names, if it names one. */
export function stageOf(event: JobEvent | undefined): ApprovalStage | undefined {
  if (event?.type !== 'progress' || typeof event.data !== 'object' || event.data === null) return undefined;
  const stage = (event.data as { stage?: unknown }).stage;
  return STAGES.find((candidate) => candidate === stage);
}

/** The latest stage named by any of the events, so a line without one keeps the stage it came in. */
function latestStage(events: readonly JobEvent[]): ApprovalStage | undefined {
  return events.map(stageOf).filter((stage) => stage !== undefined).at(-1);
}

/** Reads the approval job's done data. */
function doneOf(event: JobEvent | undefined): ApprovalDone | undefined {
  if (event?.type !== 'done' || typeof event.data !== 'object' || event.data === null) return undefined;
  const data = event.data as Partial<ApprovalDone>;
  return typeof data.version === 'number' ? { version: data.version, needsAnswers: data.needsAnswers === true } : undefined;
}

/** Words a failed job for the officer: the API's own words for a used-up budget, else the given wrapper. */
function failureText(event: JobEvent | undefined, wrap: (message: string) => string): string | undefined {
  if (event?.type !== 'failed') return undefined;
  return event.kind === 'budget' ? event.message : wrap(event.message);
}

/** Follows the amendment and approval jobs of one project. */
export function useBatchFlow({ project, reload, onCost, onVerified }: BatchFlowOptions): BatchFlow {
  const projectId = project.id;
  const nextVersion = (project.versions.filter((v) => v.confirmedAt).at(-1)?.number ?? 0) + 1;

  const [amendJob, setAmendJob] = useState<RememberedJob | null>(() => recallJob('amend', projectId) ?? null);
  const [amendError, setAmendError] = useState<string>();
  const [amendStarting, setAmendStarting] = useState(false);
  const amendEvents = useJobEvents(amendJob?.jobId ?? null);
  const amendEnded = useRef<string | null>(null);

  const [approveJob, setApproveJob] = useState<RememberedJob | null>(() => recallJob('approve', projectId) ?? null);
  const [approveStartError, setApproveStartError] = useState<string>();
  const [approveStarting, setApproveStarting] = useState(false);
  const approveEvents = useJobEvents(approveJob?.jobId ?? null);
  const approveEnded = useRef<string | null>(null);

  // The draft is saved once the amendment job ends; reload to show it, and what it cost.
  useEffect(() => {
    const { status, last } = amendEvents;
    if (!amendJob || (status !== 'done' && status !== 'failed') || amendEnded.current === amendJob.jobId) return;
    amendEnded.current = amendJob.jobId;
    forgetJob('amend', projectId);
    void reload().then((answer) => {
      if (answer.ok) onCost(newCallsCost(answer.data, amendJob.known ?? []), draftWords.draftingBadge);
      setAmendError(failureText(last, draftWords.failed));
      setAmendJob(null);
    });
  }, [amendJob, amendEvents, projectId, reload, onCost]);

  // Once the approval ends: reload, then open Results; a reading that asked questions stays on Refine to answer them,
  // and a failure stays on the verification screen with its reason.
  useEffect(() => {
    const { status, last } = approveEvents;
    if (!approveJob || (status !== 'done' && status !== 'failed') || approveEnded.current === approveJob.jobId) return;
    approveEnded.current = approveJob.jobId;
    forgetJob('approve', projectId);
    const done = doneOf(last);
    void reload().then((answer) => {
      if (answer.ok) onCost(newCallsCost(answer.data, approveJob.known ?? []), verifyWords.badge);
      if (done && !done.needsAnswers) onVerified();
      else if (done) setApproveJob(null);
    });
  }, [approveJob, approveEvents, projectId, reload, onCost, onVerified]);

  const startAmend = useCallback(async (issueIds: string[]) => {
    setAmendStarting(true);
    setAmendError(undefined);
    const started = await startAmendments(projectId, issueIds);
    setAmendStarting(false);
    if (!started.ok) {
      setAmendError(started.kind === 'budget' ? started.error : draftWords.failed(started.error));
      return;
    }
    const next = { jobId: started.data.jobId, about: String(issueIds.length), known: project.aiLog.map((call) => call.id) };
    rememberJob('amend', projectId, next);
    setAmendJob(next);
  }, [projectId, project.aiLog]);

  const startApprove = useCallback(async (input: ApproveInput) => {
    setApproveStarting(true);
    setApproveStartError(undefined);
    const started = await approveAmendments(projectId, input);
    setApproveStarting(false);
    if (!started.ok) {
      setApproveStartError(started.kind === 'budget' ? started.error : verifyWords.failed(started.error));
      return;
    }
    const next = { jobId: started.data.jobId, about: String(nextVersion), known: project.aiLog.map((call) => call.id) };
    rememberJob('approve', projectId, next);
    setApproveJob(next);
  }, [projectId, project.aiLog, nextVersion]);

  const amendRunning = amendStarting || amendJob !== null;
  const approveBusy = approveStarting || approveJob !== null;
  const progress = approveEvents.events.filter((event) => event.type === 'progress').at(-1);
  const approveFailed = approveJob !== null && approveEvents.status === 'failed' ? failureText(approveEvents.last, verifyWords.failed) : undefined;

  return {
    amend: {
      running: amendRunning,
      issueCount: amendJob?.about ? Number(amendJob.about) : undefined,
      error: amendError,
      start: (issueIds) => {
        if (!amendRunning) void startAmend(issueIds);
      },
    },
    approve: {
      active: approveBusy,
      stage: latestStage(approveEvents.events) ?? (approveBusy ? 'save' : undefined),
      message: progress?.type === 'progress' ? progress.message : undefined,
      version: approveJob?.about ? Number(approveJob.about) : nextVersion,
      finished: approveEvents.status === 'done' && doneOf(approveEvents.last)?.needsAnswers === false,
      error: approveFailed ?? approveStartError,
      start: (input) => {
        if (!approveBusy) void startApprove(input);
      },
      dismiss: () => {
        setApproveStartError(undefined);
        setApproveJob(null);
      },
    },
  };
}
