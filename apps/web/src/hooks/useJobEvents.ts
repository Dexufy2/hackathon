import { hostedWorkspace } from '@services/auth';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { jobWords } from '@constants/copy';
import type { JobEvent, JobStatus } from '@domain/jobs';
import { eventsUrl, parseJobEvent, plainJobEvent, pollJob } from '@services/jobApi';

// Follows one background job over server-sent events. The API replays a job's whole history to every new connection
// and ends the stream after done or failed, so the hook closes it then, and starts the list again on a reconnect.
// When the server can't be reached at all, the browser keeps retrying about every 3 s and never gives up by itself,
// so the hook gives up for it after a few failed tries in a row and says the connection was lost.

export interface JobEventsState { events: JobEvent[]; status: JobStatus; last?: JobEvent }

interface Feed { jobId: string; events: JobEvent[] }

const NO_EVENTS: JobEvent[] = [];
const CONNECTION_LOST: JobEvent = { type: 'failed', message: jobWords.connectionLost, kind: 'connection_lost' };
/** Failed tries in a row, with no open between them, before the hook stops waiting: about 10 s of browser retries. */
const MAX_FAILED_TRIES = 3;

/** Keeps a job's events in order with its status; a null jobId is idle, and the stream closes on done, failed, a new jobId or unmount. */
export function useJobEvents(jobId: string | null): JobEventsState {
  const [feed, setFeed] = useState<Feed | null>(null);

  useEffect(() => {
    if (jobId === null) return;
    if (hostedWorkspace()) return pollEvents(jobId, setFeed);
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
  let failedTries = 0;
  // Every connection, including the browser's own reconnect, replays the job from its first event.
  source.onopen = () => {
    failedTries = 0;
    setFeed({ jobId, events: [] });
  };
  source.onmessage = (message: MessageEvent<string>) => {
    const event = parseJobEvent(message.data);
    if (!event) return;
    add(event);
    if (event.type !== 'progress') source.close();
  };
  // CLOSED means the browser gave up, for example when the job is gone after the server restarted. CONNECTING means
  // it will try again: one blip is fine, but several failed tries in a row mean the server is down.
  source.onerror = () => {
    failedTries += 1;
    if (source.readyState !== EventSource.CLOSED && failedTries < MAX_FAILED_TRIES) return;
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

function pollEvents(jobId: string, setFeed: Dispatch<SetStateAction<Feed | null>>) {
  let stopped = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout>;
  async function tick() {
    const result = await pollJob(jobId);
    if (stopped) return;
    if (result.ok) {
      failures = 0;
      const events = result.data.events.map(plainJobEvent);
      setFeed({ jobId, events });
      if (events.length && events.at(-1)?.type !== 'progress') return;
    } else if (++failures >= MAX_FAILED_TRIES) {
      setFeed({ jobId, events: [CONNECTION_LOST] });
      return;
    }
    timer = setTimeout(() => void tick(), 1500);
  }
  void tick();
  return () => { stopped = true; clearTimeout(timer); };
}
