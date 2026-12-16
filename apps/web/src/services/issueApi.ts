import { ok } from '@civic/core';
import { waitForJob } from './jobApi';
import type { Issue, Result } from '@civic/core';
import type { IssueAnswer, IssueDetail, ListedIssue } from '@domain/issues';
import type { JobStarted } from '@domain/jobs';
import { apiGet, apiSend } from './apiClient';
import { projectPath } from './apiPaths';

// Issue routes: list the issues, open one, ask the AI about it, ask the AI for a fix, and mark it fixed.

const AI_TIMEOUT_MS = 90_000;

/** Lists the project's issues, most severe first, as the API's { issues } body. */
export function listIssues(projectId: string): Promise<Result<{ issues: ListedIssue[] }>> {
  return apiGet<{ issues: ListedIssue[] }>(projectPath(projectId, 'issues'));
}

/** Opens one issue with its clause, its witnesses replayed on the latest confirmed version, and the latest AI fix. */
export function getIssue(projectId: string, issueId: string): Promise<Result<IssueDetail>> {
  return apiGet<IssueDetail>(projectPath(projectId, 'issues', issueId));
}

/** Asks the AI a question about one issue (500 characters at most); the answer is a suggestion, never an outcome. */
export async function askAboutIssue(projectId: string, issueId: string, question: string): Promise<Result<IssueAnswer>> {
  const started = await apiSend<IssueAnswer | JobStarted>('POST', projectPath(projectId, 'issues', issueId, 'ask'), { question }, { timeoutMs: AI_TIMEOUT_MS });
  if (!started.ok) return started;
  if (!('jobId' in started.data)) return ok(started.data);
  return waitForJob<IssueAnswer>(started.data.jobId);
}

/** Starts the job that asks the AI for a fix to one issue; its done event carries the FixSuggestion. */
export function startFix(projectId: string, issueId: string): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'issues', issueId, 'fix'));
}

/** Marks one issue fixed, as the API's { issue } body; refused until a retest shows its witnesses can claim. */
export function markIssueFixed(projectId: string, issueId: string): Promise<Result<{ issue: Issue }>> {
  return apiSend<{ issue: Issue }>('POST', projectPath(projectId, 'issues', issueId, 'mark-fixed'));
}
