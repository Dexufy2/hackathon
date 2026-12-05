import type { Result, Run } from '@civic/core';
import type { JobStarted } from '@domain/jobs';
import { apiGet, apiSend } from './apiClient';
import { projectPath } from './apiPaths';

// Test run routes: start a run as a job, open a saved run, and look for new issues after an edit.

/** Starts a test run of the latest confirmed version as a job. */
export function startTestRun(projectId: string): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'runs'));
}

/** Opens one saved run with its journeys and coverage. */
export function getRun(projectId: string, runId: string): Promise<Result<Run>> {
  return apiGet<Run>(projectPath(projectId, 'runs', runId));
}

/** Starts a discovery round on a confirmed version as a job: new citizens aimed at the changed clauses. */
export function startDiscovery(projectId: string, versionNumber: number): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'versions', versionNumber, 'discover'));
}
