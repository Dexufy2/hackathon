import type { ReportLanguage, Result } from '@civic/core';
import type { JobStarted } from '@domain/jobs';
import type { Report } from '@domain/reports';
import { apiGet, apiSend } from './apiClient';
import { projectPath } from './apiPaths';

// Report routes: read the impact report, built live from the project, and start the job that writes its AI summary.
// English is the API's default, so an English request carries no language and reads exactly as before; a Bahasa
// Malaysia one asks with ?language=ms to read and { language: 'ms' } to write.

/** Reads the nine report sections as they are now, with the summary in the given language and whether it is out of date. */
export function getReport(projectId: string, language: ReportLanguage = 'en'): Promise<Result<Report>> {
  const path = projectPath(projectId, 'report');
  return apiGet<Report>(language === 'en' ? path : `${path}?language=${language}`);
}

/** Starts the job that writes the AI summary and recommendations from the verified results, in the given language. */
export function startReport(projectId: string, language: ReportLanguage = 'en'): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'report'), language === 'en' ? undefined : { language });
}
