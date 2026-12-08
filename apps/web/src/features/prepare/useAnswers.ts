import { useEffect, useRef, useState } from 'react';
import type { ProjectResponse as Project, Question, Result } from '@civic/core';
import type { QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { prepareWords } from '@constants/copy';
import { answerQuestion, confirmReading } from '@services/policyApi';
import { isReadingConfirmed } from './readingFacts';

// The officer's work on the reading: saving an answer to one question, the Clarify words typed but not saved yet, and
// confirming the reading. Each save fetches the project again, so the bar's counts and the rail follow it. Confirm can
// outlive its own answer (it may rewrite clauses with AI), so a failed Confirm fetches the project to see what really
// happened, and a timed-out one keeps checking for a while before Confirm is offered again.

/** How often, and how many times, a timed-out Confirm checks whether the reading was confirmed after all. */
const CHECK_EVERY_MS = 3_000;
const CHECKS = 20;

interface AnswersState {
  /** The question whose answer is being saved. */
  saving?: string;
  answerError?: { questionId: string; message: string };
  answer: (questionId: string, answer: QuestionAnswer) => Promise<void>;
  /** Records the Clarify words typed on one question that aren't saved yet ('' when none). */
  setDraft: (questionId: string, text: string) => void;
  /** The clauses whose questions, among those given (the cards on screen), hold unsaved words. */
  unsavedClauses: (questions: Question[]) => string[];
  /** From the press of Confirm until it is settled, checks after a timeout included. */
  confirming: boolean;
  /** While a Confirm that timed out is being checked. */
  stillConfirming: boolean;
  confirmError?: string;
  /** Confirms the reading; resolves true once the project shows it confirmed, even when Confirm's answer was lost. */
  confirm: (usesAi?: boolean) => Promise<boolean>;
}

/** Waits for the given time. */
function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Saves answers and confirms the reading of one project. */
export function useAnswers(projectId: string, reload: () => Promise<Result<Project>>): AnswersState {
  const [saving, setSaving] = useState<string | undefined>();
  const [answerError, setAnswerError] = useState<AnswersState['answerError']>();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [stillConfirming, setStillConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | undefined>();
  const onScreen = useRef(true);

  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  /** Saves one answer, then fetches the project so the counts follow; a refusal shows under that question. */
  const answer = async (questionId: string, given: QuestionAnswer) => {
    setSaving(questionId);
    setAnswerError(undefined);
    setConfirmError(undefined);
    const saved = await answerQuestion(projectId, questionId, given);
    if (saved.ok) await reload();
    else setAnswerError({ questionId, message: saved.error });
    setSaving(undefined);
  };

  /** Fetches the project again and says whether its reading is confirmed now. */
  const confirmedNow = async () => {
    const fresh = await reload();
    return fresh.ok && isReadingConfirmed(fresh.data);
  };

  /** Checks every few seconds until the reading shows confirmed, the checks run out, or the screen is gone. */
  const checkForConfirmed = async () => {
    for (let check = 0; check < CHECKS && onScreen.current; check += 1) {
      await pause(CHECK_EVERY_MS);
      if (onScreen.current && (await confirmedNow())) return true;
    }
    return false;
  };

  /** Confirms the reading; after a failure it trusts the project as fetched, and after a timeout it keeps checking. */
  const confirm = async (usesAi?: boolean) => {
    setConfirming(true);
    setConfirmError(undefined);
    const sent = await confirmReading(projectId, usesAi ? { usesAi: true } : undefined);
    if (sent.ok) {
      await reload();
      setConfirming(false);
      return true;
    }
    let confirmed = await confirmedNow();
    if (!confirmed && sent.kind === 'timeout') {
      setStillConfirming(true);
      confirmed = await checkForConfirmed();
      setStillConfirming(false);
    }
    if (!confirmed) setConfirmError(sent.kind === 'timeout' ? prepareWords.confirmUnknown : sent.error);
    setConfirming(false);
    return confirmed;
  };

  return {
    saving,
    answerError,
    answer,
    setDraft: (questionId, text) => setDrafts((all) => (all[questionId] === text ? all : { ...all, [questionId]: text })),
    // Read against the cards on screen now, so a card that is gone can never hold the officer back.
    unsavedClauses: (questions) => [...new Set(questions.filter((q) => drafts[q.id]).map((q) => q.clauseId))],
    confirming,
    stillConfirming,
    confirmError,
    confirm,
  };
}
