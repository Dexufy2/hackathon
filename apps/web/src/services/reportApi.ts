import type { Result } from '@civic/core';
import type { JobStarted } from '@domain/jobs';
import type { Report } from '@domain/reports';
import { apiGet, apiSend } from './apiClient';
import { projectPath } from './apiPaths';

// Report routes: read the impact report, built live from the project, and start the job that writes its AI summary.

/** Reads the nine report sections as they are now, with whether the AI summary is out of date. */
export function getReport(projectId: string): Promise<Result<Report>> {
  return apiGet<Report>(projectPath(projectId, 'report'));
}

/** Starts the job that writes the AI summary and recommendations from the verified results. */
export function startReport(projectId: string): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'report'));
}
