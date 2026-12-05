// Remembers a project's running reading job for this browser tab, so Prepare picks the job's stream up again when the
// officer leaves mid-reading and comes back: the saved project holds no job id until the reading is done. Session
// storage only, so nothing outlives the tab; a browser that refuses storage simply forgets.

const KEY_PREFIX = 'civic-zero:reading-job:';

/** Reads the reading job remembered for a project, or null. */
export function recallReadingJob(projectId: string): string | null {
  try {
    return window.sessionStorage.getItem(KEY_PREFIX + projectId);
  } catch {
    return null;
  }
}

/** Remembers a project's reading job, or forgets it when given null. */
export function rememberReadingJob(projectId: string, jobId: string | null): void {
  try {
    if (jobId) window.sessionStorage.setItem(KEY_PREFIX + projectId, jobId);
    else window.sessionStorage.removeItem(KEY_PREFIX + projectId);
  } catch {
    // Storage is off or full: the job is simply not remembered.
  }
}
