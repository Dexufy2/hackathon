// The summary job each project has running, kept while the app is open. A job runs on the API server whether or not
// the Report screen is showing, so the screen notes the job here when it starts it and picks its stream up again when
// the officer comes back. A page reload forgets it; the API has no route that finds a running summary job.

/** A summary job the Report screen started: its id, and the AI calls already logged then, to cost the job afterwards. */
export interface SummaryJob {
  jobId: string;
  knownCallIds: string[];
}

const running = new Map<string, SummaryJob>();

/** Notes the summary job a project has running. */
export function rememberSummaryJob(projectId: string, job: SummaryJob): void {
  running.set(projectId, job);
}

/** Finds the summary job a project has running, if the screen started one while the app has been open. */
export function recallSummaryJob(projectId: string): SummaryJob | undefined {
  return running.get(projectId);
}

/** Forgets a project's summary job once it has ended. */
export function forgetSummaryJob(projectId: string): void {
  running.delete(projectId);
}
