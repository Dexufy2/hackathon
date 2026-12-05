// Remembers a project's running test job for this browser tab, so the Test screen picks the job's stream up again when
// the officer leaves the step mid-run and comes back: the saved run holds no job id. Session storage only, so nothing
// outlives the tab; a browser that refuses storage simply forgets.

const KEY_PREFIX = 'civic-zero:run-job:';

/** Reads the test job remembered for a project, or null. */
export function recallRunJob(projectId: string): string | null {
  try {
    return window.sessionStorage.getItem(KEY_PREFIX + projectId);
  } catch {
    return null;
  }
}

/** Remembers a project's test job, or forgets it when given null. */
export function rememberRunJob(projectId: string, jobId: string | null): void {
  try {
    if (jobId) window.sessionStorage.setItem(KEY_PREFIX + projectId, jobId);
    else window.sessionStorage.removeItem(KEY_PREFIX + projectId);
  } catch {
    // Storage is off or full: the job is simply not remembered.
  }
}
