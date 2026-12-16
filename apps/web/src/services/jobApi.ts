import { fail, ok, type Result } from '@civic/core';
import { apiUrl } from '@config/env';
import { apiErrorWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';
import { apiGet, apiSend } from './apiClient';

// Job routes: the URL of a job's server-sent event stream, reading one event from it, and asking a job to stop.
// A job that stops on the usage limit says so in one plain line; the server's words about AI spend never reach a screen.

/** Builds the URL of a job's event stream, for an EventSource. */
export function eventsUrl(jobId: string): string {
  return `${apiUrl}/api/jobs/${encodeURIComponent(jobId)}/events`;
}

/** Asks a running job to stop. Only a test run (ends done; the run is saved incomplete, "Cancelled") and a discovery
 * round not yet past its start (ends failed, kind 'cancelled') listen; other jobs finish as usual. */
export function cancelJob(jobId: string): Promise<Result<{ ok: true }>> {
  return apiSend<{ ok: true }>('POST', `/api/jobs/${encodeURIComponent(jobId)}/cancel`);
}

/** Reads one event's data line as a JobEvent, or undefined when it isn't one. */
export function parseJobEvent(text: string): JobEvent | undefined {
  const value = parseJson(text);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const event = value as Record<string, unknown>;
  const hasMessage = typeof event.message === 'string';
  if (event.type === 'progress' && hasMessage) return event as JobEvent;
  if (event.type === 'failed' && hasMessage && typeof event.kind === 'string') return plainJobEvent(event as JobEvent);
  return event.type === 'done' ? (event as JobEvent) : undefined;
}

/** Gives a job event as a screen may show it: a usage-limit failure carries the plain line, never the server's words. */
export function plainJobEvent<E extends JobEvent>(event: E): E {
  return event.type === 'failed' && event.kind === 'budget' ? ({ ...event, message: apiErrorWords.budget } as E) : event;
}

/** Parses JSON text, or gives undefined when it isn't JSON. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function pollJob(jobId: string) {
  return apiGet<{ events: JobEvent[] }>(`/api/jobs/${encodeURIComponent(jobId)}`);
}

const POLL_INTERVAL_MS = 1500;
const MAX_POLL_FAILURES = 3;
const MAX_WAIT_MS = 120_000;

/** Polls a hosted background job until done or failed, tolerating up to 3 consecutive transient errors and capping total wait at 120 s. */
export async function waitForJob<T>(
  jobId: string,
  options?: { maxWaitMs?: number; intervalMs?: number; maxFailures?: number },
): Promise<Result<T>> {
  const maxWaitMs = options?.maxWaitMs ?? MAX_WAIT_MS;
  const intervalMs = options?.intervalMs ?? POLL_INTERVAL_MS;
  const maxFailures = options?.maxFailures ?? MAX_POLL_FAILURES;
  const deadline = Date.now() + maxWaitMs;
  let failures = 0;

  for (;;) {
    const job = await pollJob(jobId);
    if (job.ok) {
      failures = 0;
      const last = job.data.events.at(-1);
      if (last?.type === 'failed') {
        const plain = plainJobEvent(last);
        return fail(plain.message, plain.kind);
      }
      if (last?.type === 'done') return ok(last.data as T);
    } else {
      failures += 1;
      if (failures >= maxFailures) return job;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) return fail(apiErrorWords.timeout, 'timeout');
    await new Promise((resolve) => setTimeout(resolve, Math.min(intervalMs, remaining)));
  }
}
