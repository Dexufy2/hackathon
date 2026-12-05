import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { jobWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { eventsUrl, parseJobEvent } from '@services/jobApi';

// Follows one background job over server-sent events. The API replays a job's whole history to every new connection
// and ends the stream after done or failed, so the hook closes it then, and starts the list again on a reconnect.

export interface JobEventsState { events: JobEvent[]; status: JobStatus; last?: JobEvent }

interface Feed { jobId: string; events: JobEvent[] }

const NO_EVENTS: JobEvent[] = [];
const CONNECTION_LOST: JobEvent = { type: 'failed', message: jobWords.connectionLost, kind: 'connection_lost' };

/** Keeps a job's events in order with its status; a null jobId is idle, and the stream closes on done, failed, a new jobId or unmount. */
export function useJobEvents(jobId: string | null): JobEventsState {
  const [feed, setFeed] = useState<Feed | null>(null);

  useEffect(() => {
    if (jobId === null) return;
    return followJob(jobId, setFeed);
  }, [jobId]);

  const events = feed?.jobId === jobId ? feed.events : NO_EVENTS;
  const last = events.at(-1);
  return { events, status: statusOf(jobId, last), last };
}

/** Opens a job's event stream and feeds its events into state; returns the function that closes the stream. */
function followJob(jobId: string, setFeed: Dispatch<SetStateAction<Feed | null>>): () => void {
  const source = new EventSource(eventsUrl(jobId));
  const add = (event: JobEvent): void => {
    setFeed((feed) => ({ jobId, events: feed?.jobId === jobId ? [...feed.events, event] : [event] }));
  };
  // Every connection, including the browser's own reconnect, replays the job from its first event.
  source.onopen = () => setFeed({ jobId, events: [] });
  source.onmessage = (message: MessageEvent<string>) => {
    const event = parseJobEvent(message.data);
    if (!event) return;
    add(event);
    if (event.type !== 'progress') source.close();
  };
  // CLOSED means the browser gave up, for example when the job is gone after the server restarted.
  source.onerror = () => {
    if (source.readyState !== EventSource.CLOSED) return;
    source.close();
    add(CONNECTION_LOST);
  };
  return () => source.close();
}

/** Reads a job's status from its last event: idle with no job, running until done or failed arrives. */
function statusOf(jobId: string | null, last: JobEvent | undefined): JobStatus {
  if (jobId === null) return 'idle';
  if (last?.type === 'done') return 'done';
  return last?.type === 'failed' ? 'failed' : 'running';
}
