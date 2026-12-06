import { ok, fail } from '@civic/core';
import { durable, enqueueJob, currentCloudJob } from './durableJobs.js';
import { findRunningJob, startJob, type JobListener } from './jobService.js';

export function queueWork<T>(kind: string, projectId: string, input: T, work: (input: T, emit: JobListener, signal: AbortSignal) => Promise<void>) {
  if (durable) return enqueueJob(kind, projectId, input);
  const conflicts = ['run', 'discover'].includes(kind) ? ['run', 'discover'] : [kind];
  if (conflicts.some((other) => findRunningJob(projectId, other))) return fail('A job is already running.', 'conflict');
  return ok(startJob(kind, projectId, (emit, signal) => work(input, emit, signal)));
}

export function runningJob(projectId: string, kind: string) {
  return durable ? currentCloudJob(projectId, kind) : findRunningJob(projectId, kind)?.id;
}
