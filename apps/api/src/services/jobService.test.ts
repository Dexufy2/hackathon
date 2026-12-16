import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelJob, findRunningJob, followJob, getJob, startJob, subscribe, type JobEvent } from './jobService.js';

/** Collects every event a job sends to one subscriber. */
function collect(jobId: string): JobEvent[] {
  const seen: JobEvent[] = [];
  subscribe(jobId, (e) => seen.push(e));
  return seen;
}

describe('jobService', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { logged.mockRestore(); });

  it('replays past events to a late subscriber', async () => {
    const id = startJob('test', 'p-1', async (emit) => {
      emit({ type: 'progress', message: 'one' });
      emit({ type: 'progress', message: 'two' });
      emit({ type: 'done', data: 3 });
    });
    await vi.waitFor(() => expect(getJob(id)?.status).toBe('done'));
    expect(collect(id)).toEqual([
      { type: 'progress', message: 'one' }, { type: 'progress', message: 'two' }, { type: 'done', data: 3 },
    ]);
  });

  it('streams new events to an early subscriber and drops events after done', async () => {
    let release!: () => void;
    const id = startJob('test', 'p-1', async (emit) => {
      await new Promise<void>((r) => { release = r; });
      emit({ type: 'done' });
      emit({ type: 'progress', message: 'too late' });
    });
    const seen = collect(id);
    release();
    await vi.waitFor(() => expect(seen).toEqual([{ type: 'done' }]));
  });

  it('adds done when the work forgets to', async () => {
    const id = startJob('test', 'p-1', async () => {});
    await vi.waitFor(() => expect(getJob(id)?.events).toEqual([{ type: 'done' }]));
  });

  it('fails the job with the parsed error when the work throws', async () => {
    const id = startJob('test', 'p-1', async () => { throw Object.assign(new Error('expired'), { name: 'ExpiredTokenException' }); });
    await vi.waitFor(() => expect(getJob(id)?.status).toBe('failed'));
    expect(getJob(id)?.events).toEqual([{
      type: 'failed',
      kind: 'auth_expired',
      message: 'The AI service connection expired. Wait a moment, then press Resume. If this continues, contact your Civic Zero administrator.',
    }]);
  });

  it('aborts the signal on cancel and reports a cancelled failure when the work throws', async () => {
    const id = startJob('test', 'p-1', (_emit, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    cancelJob(id);
    await vi.waitFor(() => expect(getJob(id)?.events).toEqual([{ type: 'failed', kind: 'cancelled', message: 'You stopped this job.' }]));
    expect(logged).not.toHaveBeenCalled();
  });

  it('follows a job from its first event to its last', async () => {
    let release!: () => void;
    const id = startJob('test', 'p-1', async (emit) => {
      emit({ type: 'progress', message: 'before' });
      await new Promise<void>((r) => { release = r; });
      emit({ type: 'progress', message: 'after' });
    });
    const seen: JobEvent[] = [];
    const following = (async () => { for await (const e of followJob(id)) seen.push(e); })();
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    release();
    await following;
    expect(seen).toEqual([{ type: 'progress', message: 'before' }, { type: 'progress', message: 'after' }, { type: 'done' }]);
  });

  it('stops following when the reader goes away, while the job keeps running', async () => {
    const id = startJob('test', 'p-1', async (emit) => {
      emit({ type: 'progress', message: 'started' });
      await new Promise(() => {});
    });
    const reader = new AbortController();
    const seen: JobEvent[] = [];
    const following = (async () => { for await (const e of followJob(id, reader.signal)) seen.push(e); })();
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    reader.abort();
    await following;
    expect(seen).toEqual([{ type: 'progress', message: 'started' }]);
    expect(getJob(id)?.status).toBe('running');
  });

  it('ends at once for an unknown job', async () => {
    const seen: JobEvent[] = [];
    for await (const e of followJob('j-missing')) seen.push(e);
    expect(seen).toEqual([]);
  });

  it('finds the running job of one kind for a project until it ends', async () => {
    let finish = (): void => {};
    const id = startJob('reading', 'p-find', () => new Promise<void>((resolve) => { finish = resolve; }));
    expect(findRunningJob('p-find', 'reading')).toMatchObject({ id, kind: 'reading', projectId: 'p-find', status: 'running' });
    expect(findRunningJob('p-find', 'suite')).toBeUndefined();
    expect(findRunningJob('p-other', 'reading')).toBeUndefined();
    finish();
    await vi.waitFor(() => expect(getJob(id)?.status).toBe('done'));
    expect(findRunningJob('p-find', 'reading')).toBeUndefined();
  });
});
