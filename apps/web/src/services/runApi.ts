import { fail, ok, type Result, type RunResponse as Run } from '@civic/core';
import { apiErrorWords } from '@constants/copy';
import type { JobStarted } from '@domain/jobs';
import { apiGet, apiSend } from './apiClient';
import { projectPath } from './apiPaths';

// Test run routes: start a run as a job, find the run going now, open a saved run, and look for new issues after an
// edit.

/** Starts a test run of the latest confirmed version as a job. */
export function startTestRun(projectId: string): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'runs'));
}

/** Finds the job of the project's running test run: its id, null when no test is running, or a failure when the API
 * couldn't be asked or gave no job id. apiClient gives a failure no kind only when the API answered with its own
 * words, which this route does only to say no test is running (404). */
export async function findRunJob(projectId: string): Promise<Result<JobStarted | null>> {
  const found = await apiGet<unknown>(projectPath(projectId, 'runs', 'current'));
  if (!found.ok) return found.kind !== undefined ? found : ok(null);
  return isJobStarted(found.data) ? ok(found.data) : fail(apiErrorWords.badResponse, 'bad_response');
}

/** Checks an answer carries a job id before anything follows it. */
function isJobStarted(value: unknown): value is JobStarted {
  return typeof value === 'object' && value !== null && typeof (value as { jobId?: unknown }).jobId === 'string';
}

/** Opens one saved run with its journeys and coverage. */
export function getRun(projectId: string, runId: string): Promise<Result<Run>> {
  return apiGet<Run>(projectPath(projectId, 'runs', runId));
}

/** Starts a discovery round on a confirmed version as a job: new citizens aimed at the changed clauses. */
export function startDiscovery(projectId: string, versionNumber: number): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'versions', versionNumber, 'discover'));
}
