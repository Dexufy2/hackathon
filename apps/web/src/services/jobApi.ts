import type { Result } from '@civic/core';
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
export function plainJobEvent(event: JobEvent): JobEvent {
  return event.type === 'failed' && event.kind === 'budget' ? { ...event, message: apiErrorWords.budget } : event;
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
