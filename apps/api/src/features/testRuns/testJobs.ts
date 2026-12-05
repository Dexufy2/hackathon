import { findRunningJob } from '../../services/jobService.js';

// The two background jobs that change a project's test suite: a full test run and a discovery round. Only one of
// them may run for a project at a time.

export const RUN_JOB = 'run';
export const DISCOVER_JOB = 'discover';
export const STILL_RUNNING = 'A test is already running. Wait for it to finish.';
export const NO_RUN_RUNNING = 'No test is running for this project.';

/** Tells whether a test run or a discovery round is going for the project. */
export function isTesting(projectId: string): boolean {
  return [RUN_JOB, DISCOVER_JOB].some((kind) => findRunningJob(projectId, kind) !== undefined);
}

/** Gives the job id of the project's running test run, if one is going; a discovery round is not a test run. */
export function currentRunJob(projectId: string): string | undefined {
  return findRunningJob(projectId, RUN_JOB)?.id;
}
