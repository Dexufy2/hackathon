import { ownerId } from './identity.js';
import { randomUUID } from 'node:crypto';
import { parseError } from '../utils/errorParser.js';

// In-memory background jobs. Each job keeps its events so a late subscriber sees the full history.

export type JobEvent =
  | { type: 'progress'; message: string; data?: unknown }
  // fault is the kind of system failure behind a job that still saved a partial result, such as an incomplete test run.
  | { type: 'done'; data?: unknown; fault?: string }
  | { type: 'failed'; message: string; kind: string };
export type JobListener = (e: JobEvent) => void;
export type JobWork = (emit: JobListener, signal: AbortSignal) => Promise<void>;
export interface JobState { id: string; kind: string; projectId: string; status: 'running' | 'done' | 'failed'; startedAt: string; events: JobEvent[] }

interface Job { owner: string; state: JobState; listeners: Set<JobListener>; controller: AbortController }

const jobs = new Map<string, Job>();
const CANCELLED: JobEvent = { type: 'failed', message: 'You stopped this job.', kind: 'cancelled' };

/** Starts work in the background and returns its job id at once. */
export function startJob(kind: string, projectId: string, work: JobWork): string {
  const id = `j-${randomUUID().slice(0, 8)}`;
  const state: JobState = { id, kind, projectId, status: 'running', startedAt: new Date().toISOString(), events: [] };
  const job: Job = { owner: ownerId(), state, listeners: new Set(), controller: new AbortController() };
  jobs.set(id, job);
  void runWork(job, work);
  return id;
}

/** Runs a job's work and makes sure the job ends with exactly one done or failed event. */
async function runWork(job: Job, work: JobWork): Promise<void> {
  try {
    await work((e) => emitEvent(job, e), job.controller.signal);
    emitEvent(job, { type: 'done' });
  } catch (cause) {
    if (job.state.status !== 'running') return;
    emitEvent(job, job.controller.signal.aborted ? CANCELLED : failedEvent(cause));
  }
}

/** Builds the failed event for a thrown error, logging it once through parseError. */
function failedEvent(cause: unknown): JobEvent {
  const { message, kind } = parseError(cause);
  return { type: 'failed', message, kind };
}

/** Records an event and tells every listener; a done or failed event closes the job and later events are dropped. */
function emitEvent(job: Job, event: JobEvent): void {
  if (job.state.status !== 'running') return;
  job.state.events.push(event);
  if (event.type !== 'progress') job.state.status = event.type;
  for (const listener of job.listeners) listener(event);
  if (event.type !== 'progress') job.listeners.clear();
}

/** Sends a job's past events to the listener now, then each new one; returns a function that stops listening. */
export function subscribe(jobId: string, listener: JobListener): () => void {
  const job = ownedJob(jobId);
  if (!job) return () => {};
  for (const event of job.state.events) listener(event);
  if (job.state.status !== 'running') return () => {};
  job.listeners.add(listener);
  return () => job.listeners.delete(listener);
}

/** Returns a copy of a job's state, or undefined for an unknown id. */
export function getJob(jobId: string): JobState | undefined {
  const job = ownedJob(jobId);
  return job && { ...job.state, events: [...job.state.events] };
}

/** Returns a copy of a project's running job of the given kind, or undefined when none is running. */
export function findRunningJob(projectId: string, kind: string): JobState | undefined {
  const job = [...jobs.values()].find(({ state, owner }) => owner === ownerId() && state.projectId === projectId && state.kind === kind && state.status === 'running');
  return job && getJob(job.state.id);
}

/** Asks a running job to stop by aborting its signal; the work decides how to finish. */
export function cancelJob(jobId: string): void {
  ownedJob(jobId)?.controller.abort();
}

interface Inbox { next: () => Promise<JobEvent | undefined>; close: () => void }

/** Queues a job's events for one reader; next() waits for the next event, or gives undefined once the signal aborts. */
function openInbox(jobId: string, signal?: AbortSignal): Inbox {
  const queued: JobEvent[] = [];
  let wake = (): void => {};
  const unsubscribe = subscribe(jobId, (e) => { queued.push(e); wake(); });
  const onAbort = (): void => wake();
  signal?.addEventListener('abort', onAbort);
  const next = async (): Promise<JobEvent | undefined> => {
    while (queued.length === 0 && !signal?.aborted) await new Promise<void>((resolve) => { wake = resolve; });
    return signal?.aborted ? undefined : queued.shift();
  };
  return { next, close: () => { unsubscribe(); signal?.removeEventListener('abort', onAbort); } };
}

/** Yields a job's past and new events in order, ending after done or failed, or when the signal aborts. */
export async function* followJob(jobId: string, signal?: AbortSignal): AsyncGenerator<JobEvent> {
  if (!ownedJob(jobId)) return;
  const inbox = openInbox(jobId, signal);
  try {
    let event = await inbox.next();
    while (event) {
      yield event;
      event = event.type === 'progress' ? await inbox.next() : undefined;
    }
  } finally {
    inbox.close();
  }
}

function ownedJob(id: string) {
  const job = jobs.get(id);
  return job?.owner === ownerId() ? job : undefined;
}
