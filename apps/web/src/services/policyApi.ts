import { ok, type PolicyVersion, type Question, type Result } from '@civic/core';
import type { JobStarted } from '@domain/jobs';
import { apiSend } from './apiClient';
import { projectPath } from './apiPaths';
import { waitForJob } from './jobApi';

// Policy routes: upload a policy document (.pdf, .docx, .txt, .md) to read, answer the reader's questions, and confirm the reading.

const AI_TIMEOUT_MS = 90_000;

/** A question's answer: confirm the proposed reading, clarify it in the officer's words, or say not sure. */
export type QuestionAnswer = NonNullable<Question['answer']>;

/** Uploads a policy document (.pdf, .docx, .txt, .md) and starts reading it as a job; follow the jobId's events for progress. */
export function uploadPolicy(projectId: string, file: File): Promise<Result<JobStarted>> {
  const form = new FormData();
  form.append('file', file);
  return apiSend<JobStarted>('POST', projectPath(projectId, 'policy'), form);
}

/** Saves the officer's answer to one question of the latest version and returns the updated question. */
export function answerQuestion(projectId: string, questionId: string, answer: QuestionAnswer): Promise<Result<Question>> {
  return apiSend<Question>('PATCH', projectPath(projectId, 'questions', questionId), answer);
}

/** Confirms the latest version's reading once every question is answered, and returns that version. */
export async function confirmReading(projectId: string, options?: { usesAi?: boolean }): Promise<Result<PolicyVersion>> {
  const started = await apiSend<PolicyVersion | JobStarted>(
    'POST',
    projectPath(projectId, 'policy', 'confirm'),
    undefined,
    options?.usesAi ? { timeoutMs: AI_TIMEOUT_MS } : undefined,
  );
  if (!started.ok) return started;
  if (!('jobId' in started.data)) return ok(started.data);
  return waitForJob<PolicyVersion>(started.data.jobId);
}
