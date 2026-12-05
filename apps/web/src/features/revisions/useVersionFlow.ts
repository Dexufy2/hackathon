import { useCallback, useEffect, useRef, useState } from 'react';
import type { Project, Result } from '@civic/core';
import type { QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { refineWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import type { VersionInput } from '@domain/revisions';
import { useJobEvents } from '@hooks/useJobEvents';
import { answerQuestion, confirmReading } from '@services/policyApi';
import { retestVersion, startVersion } from '@services/revisionApi';
import { claimFinish, forgetJob, recallJob, releaseFinish, rememberJob, type RememberedJob } from './jobMemory';
import { newCallsCost, versionAwaitingRetest, type MadeVersion } from './refineFacts';
import type { VersionPhase } from './RefineScreen';
import { latestConfirmed } from './retestFacts';

// "Create version N and retest", end to end. The draft goes to the API, whose job has the AI reread the edited clause
// into a new, unconfirmed version. Its questions are answered inline; then the reading is confirmed (always, even with
// no questions, since the API retests only a confirmed version, and confirming may itself ask the AI to apply a
// Clarify answer) and the version is retested, with no AI call. A retest adds a record each time it runs, so it runs
// only from the officer's press or straight after the reading they asked for, once, and never from opening the screen.

interface VersionFlowOptions {
  project: Project;
  reload: () => Promise<Result<Project>>;
  /** Called with what the AI reading cost, for the top bar. */
  onCost: (usd: number) => void;
  /** Called once the new version is retested, to open Retest. */
  onRetested: () => void;
}

export interface VersionFlow {
  phase: VersionPhase;
  create: (input: VersionInput) => void;
  answer: (questionId: string, answer: QuestionAnswer) => void;
  answeringId?: string;
  answerError?: string;
  retest: () => void;
}

/** Follows a new version from the draft through its reading, questions, confirmation and retest. */
export function useVersionFlow({ project, reload, onCost, onRetested }: VersionFlowOptions): VersionFlow {
  const projectId = project.id;
  const [job, setJob] = useState<RememberedJob | null>(() => recallJob('version', projectId) ?? null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string>();
  const [reloadedJobId, setReloadedJobId] = useState<string>();
  const [step, setStep] = useState<'confirming' | 'retesting'>();
  const [stepError, setStepError] = useState<string>();
  const [answeringId, setAnsweringId] = useState<string>();
  const [answerError, setAnswerError] = useState<string>();
  const { status, last } = useJobEvents(job?.jobId ?? null);
  // The retested version, held on screen until Retest opens: the reload after the retest no longer lists it as
  // waiting, and without it the screen would fall back to the draft for a moment.
  const [handedOff, setHandedOff] = useState<MadeVersion>();
  const endedJobId = useRef<string | null>(null);
  const nextNumber = (latestConfirmed(project)?.number ?? 0) + 1;

  /** Confirms the reading unless it already is, then retests the version once and opens Retest. */
  const finish = useCallback(
    async (made: MadeVersion) => {
      if (!claimFinish(projectId)) return;
      const number = made.version.number;
      setStepError(undefined);
      const ready = made.version.confirmedAt ? true : await confirm(projectId, number, reload, setStep);
      if (ready !== true) {
        setStep(undefined);
        setStepError(ready);
        releaseFinish(projectId);
        return;
      }
      setStep('retesting');
      const retested = await retestVersion(projectId, number);
      if (retested.ok) setHandedOff(made);
      await reload();
      setStep(undefined);
      releaseFinish(projectId);
      if (retested.ok) onRetested();
      else setStepError(refineWords.retestFailed(retested.error));
    },
    [projectId, reload, onRetested],
  );

  // Once the reading ends, reload the project to show the new version. With no questions, go straight on to confirm
  // and retest: that is what "Create version N and retest" asked for.
  useEffect(() => {
    if (!job || (status !== 'done' && status !== 'failed') || endedJobId.current === job.jobId) return;
    endedJobId.current = job.jobId;
    forgetJob('version', projectId);
    void reload().then((answer) => {
      setReloadedJobId(job.jobId);
      if (!answer.ok) return;
      onCost(newCallsCost(answer.data, job.known ?? []));
      const made = status === 'done' ? versionAwaitingRetest(answer.data) : undefined;
      if (made && !made.version.confirmedAt && made.version.model.questions.length === 0) void finish(made);
    });
  }, [job, status, projectId, reload, onCost, finish]);

  const create = useCallback(
    async (input: VersionInput) => {
      setStarting(true);
      setStartError(undefined);
      const started = await startVersion(projectId, input);
      setStarting(false);
      if (!started.ok) {
        setStartError(started.error);
        return;
      }
      const next = { jobId: started.data.jobId, about: String(nextNumber), known: project.aiLog.map((call) => call.id), sent: input };
      rememberJob('version', projectId, next);
      setJob(next);
    },
    [projectId, nextNumber, project.aiLog],
  );

  const answer = useCallback(
    async (questionId: string, value: QuestionAnswer) => {
      setAnsweringId(questionId);
      setAnswerError(undefined);
      const saved = await answerQuestion(projectId, questionId, value);
      if (saved.ok) await reload();
      else setAnswerError(saved.error);
      setAnsweringId(undefined);
    },
    [projectId, reload],
  );

  const reading = starting || status === 'running' || (job !== null && status === 'done' && reloadedJobId !== job.jobId);
  const made = handedOff ?? versionAwaitingRetest(project);
  return {
    phase: phaseOf({ reading, number: Number(job?.about ?? nextNumber), last, made, step: handedOff ? 'retesting' : step, stepError, startError, failed: status === 'failed' ? last : undefined }),
    create: (input) => {
      if (!reading && !made) void create(input);
    },
    answer: (questionId, value) => void answer(questionId, value),
    answeringId,
    answerError,
    retest: () => {
      if (made && !handedOff) void finish(made);
    },
  };
}

/** Confirms the version's reading. Gives true once it is confirmed, or the API's refusal; a confirmation that answered
 * with an error but went through anyway (checked by reloading) counts as confirmed. */
async function confirm(
  projectId: string,
  number: number,
  reload: () => Promise<Result<Project>>,
  setStep: (step: 'confirming') => void,
): Promise<true | string> {
  setStep('confirming');
  const confirmed = await confirmReading(projectId);
  if (confirmed.ok) return true;
  const after = await reload();
  const went = after.ok && Boolean(after.data.versions.find((version) => version.number === number)?.confirmedAt);
  return went ? true : confirmed.error;
}

interface PhaseFacts {
  reading: boolean;
  number: number;
  last?: JobEvent;
  made?: MadeVersion;
  step?: 'confirming' | 'retesting';
  stepError?: string;
  startError?: string;
  failed?: JobEvent;
}

/** Works out the phase: being read, read and waiting, or a draft with the last reason it didn't go through. */
function phaseOf({ reading, number, last, made, step, stepError, startError, failed }: PhaseFacts): VersionPhase {
  if (reading) return { kind: 'reading', version: number, last };
  if (made) return { kind: 'read', version: made.version, base: made.base, step, error: stepError };
  if (startError) return { kind: 'draft', error: startError };
  if (failed?.type !== 'failed') return { kind: 'draft' };
  return { kind: 'draft', error: failed.kind === 'budget' ? failed.message : refineWords.readFailed(number, failed.message) };
}
