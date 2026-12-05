// A background job as the API streams it (apps/api/src/services/jobService.ts). The web never imports the API, so the
// shapes are declared again here and must stay equal to it.

/** One event of a job: progress lines while it runs, then exactly one done or failed. */
export type JobEvent =
  | { type: 'progress'; message: string; data?: unknown }
  | { type: 'done'; data?: unknown }
  | { type: 'failed'; message: string; kind: string };

/** Where a followed job is: idle with no job, running until done or failed arrives. */
export type JobStatus = 'idle' | 'running' | 'done' | 'failed';

/** What every route that starts a background job answers with. */
export interface JobStarted { jobId: string }
