import { useState } from 'react';
import type { Project, Question, Result } from '@civic/core';
import type { QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { answerQuestion, confirmReading } from '@services/policyApi';

// The officer's work on the reading: saving an answer to one question, the Clarify words typed but not saved yet, and
// confirming the reading. Each save fetches the project again, so the bar's counts and the rail follow it.

interface AnswersState {
  /** The question whose answer is being saved. */
  saving?: string;
  answerError?: { questionId: string; message: string };
  answer: (questionId: string, answer: QuestionAnswer) => Promise<void>;
  /** Records the Clarify words typed on one question that aren't saved yet ('' when none). */
  setDraft: (questionId: string, text: string) => void;
  /** The clauses whose questions, among those given (the cards on screen), hold unsaved words. */
  unsavedClauses: (questions: Question[]) => string[];
  confirming: boolean;
  confirmError?: string;
  /** Confirms the reading; resolves true once it is confirmed and the project fetched again. */
  confirm: () => Promise<boolean>;
}

/** Saves answers and confirms the reading of one project. */
export function useAnswers(projectId: string, reload: () => Promise<Result<Project>>): AnswersState {
  const [saving, setSaving] = useState<string | undefined>();
  const [answerError, setAnswerError] = useState<AnswersState['answerError']>();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | undefined>();

  const answer = async (questionId: string, given: QuestionAnswer) => {
    setSaving(questionId);
    setAnswerError(undefined);
    setConfirmError(undefined);
    const saved = await answerQuestion(projectId, questionId, given);
    if (saved.ok) await reload();
    else setAnswerError({ questionId, message: saved.error });
    setSaving(undefined);
  };

  const confirm = async () => {
    setConfirming(true);
    setConfirmError(undefined);
    const confirmed = await confirmReading(projectId);
    if (confirmed.ok) await reload();
    else setConfirmError(confirmed.error);
    setConfirming(false);
    return confirmed.ok;
  };

  return {
    saving,
    answerError,
    answer,
    setDraft: (questionId, text) => setDrafts((all) => (all[questionId] === text ? all : { ...all, [questionId]: text })),
    // Read against the cards on screen now, so a card that is gone can never hold the officer back.
    unsavedClauses: (questions) => [...new Set(questions.filter((q) => drafts[q.id]).map((q) => q.clauseId))],
    confirming,
    confirmError,
    confirm,
  };
}
