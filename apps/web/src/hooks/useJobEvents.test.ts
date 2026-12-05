import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jobWords } from '@constants/copy';
import { eventsUrl } from '@services/jobApi';
import { useJobEvents } from './useJobEvents';

/** A stand-in for the browser's EventSource that a test drives by hand. */
class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readonly url: string;
  readyState = FakeEventSource.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  close = vi.fn(() => { this.readyState = FakeEventSource.CLOSED; });

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  /** Opens the connection, as the server's first byte does. */
  open(): void {
    this.readyState = FakeEventSource.OPEN;
    act(() => this.onopen?.(new Event('open')));
  }

  /** Delivers one data line from the server. */
  send(data: unknown): void {
    act(() => this.onmessage?.(new MessageEvent('message', { data: typeof data === 'string' ? data : JSON.stringify(data) })));
  }

  /** Reports a connection error; closed means the browser gave up instead of reconnecting. */
  fail(closed: boolean): void {
    this.readyState = closed ? FakeEventSource.CLOSED : FakeEventSource.CONNECTING;
    act(() => this.onerror?.(new Event('error')));
  }
}

/** The most recently opened fake stream. */
function latest(): FakeEventSource {
  const source = FakeEventSource.instances.at(-1);
  if (!source) throw new Error('No EventSource was opened');
  return source;
}

const PROGRESS = { type: 'progress', message: 'Round 1 done: 12 citizens tested.', data: { round: 1 } };

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useJobEvents', () => {
  it('stays idle and opens nothing without a job', () => {
    const { result } = renderHook(() => useJobEvents(null));
    expect(result.current).toEqual({ events: [], status: 'idle', last: undefined });
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it("follows the job's event stream and keeps every event in order", () => {
    const { result } = renderHook(() => useJobEvents('j-1'));
    expect(latest().url).toBe(eventsUrl('j-1'));
    expect(result.current.status).toBe('running');
    latest().open();
    latest().send(PROGRESS);
    latest().send({ type: 'progress', message: 'Round 2 done: 20 citizens tested.' });
    expect(result.current.events.map((event) => event.type)).toEqual(['progress', 'progress']);
    expect(result.current).toMatchObject({ status: 'running', last: { message: 'Round 2 done: 20 citizens tested.' } });
  });

  it('closes the stream on done', () => {
    const { result } = renderHook(() => useJobEvents('j-1'));
    latest().send(PROGRESS);
    latest().send({ type: 'done', data: { runId: 'r-1' } });
    expect(result.current).toMatchObject({ status: 'done', last: { type: 'done', data: { runId: 'r-1' } } });
    expect(latest().close).toHaveBeenCalledTimes(1);
  });

  it('closes the stream on failed', () => {
    const { result } = renderHook(() => useJobEvents('j-1'));
    latest().send({ type: 'failed', message: 'You stopped this job.', kind: 'cancelled' });
    expect(result.current).toMatchObject({ status: 'failed', last: { message: 'You stopped this job.' } });
    expect(latest().close).toHaveBeenCalledTimes(1);
  });

  it('closes the old stream and starts fresh when the job changes', () => {
    const { result, rerender } = renderHook(({ id }) => useJobEvents(id), { initialProps: { id: 'j-1' as string | null } });
    const first = latest();
    first.send(PROGRESS);
    rerender({ id: 'j-2' });
    expect(first.close).toHaveBeenCalled();
    expect(latest().url).toBe(eventsUrl('j-2'));
    expect(result.current).toEqual({ events: [], status: 'running', last: undefined });
    rerender({ id: null });
    expect(latest().close).toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
  });

  it('closes the stream on unmount', () => {
    const { unmount } = renderHook(() => useJobEvents('j-1'));
    unmount();
    expect(latest().close).toHaveBeenCalled();
  });

  it('starts the list again when the browser reconnects, because the server replays the whole history', () => {
    const { result } = renderHook(() => useJobEvents('j-1'));
    latest().open();
    latest().send(PROGRESS);
    latest().fail(false);
    latest().open();
    latest().send(PROGRESS);
    expect(result.current.events).toHaveLength(1);
    expect(latest().close).not.toHaveBeenCalled();
  });

  it('ends as failed with a plain message when the stream is lost for good', () => {
    const { result } = renderHook(() => useJobEvents('j-1'));
    latest().send(PROGRESS);
    latest().fail(true);
    expect(result.current).toMatchObject({
      status: 'failed', last: { type: 'failed', message: jobWords.connectionLost, kind: 'connection_lost' },
    });
    expect(latest().close).toHaveBeenCalled();
  });

  it('gives up as lost after three failed tries in a row while the browser keeps reconnecting', () => {
    const { result } = renderHook(() => useJobEvents('j-1'));
    latest().fail(false);
    latest().fail(false);
    expect(result.current.status).toBe('running');
    expect(latest().close).not.toHaveBeenCalled();
    latest().fail(false);
    expect(result.current).toMatchObject({
      status: 'failed', last: { type: 'failed', message: jobWords.connectionLost, kind: 'connection_lost' },
    });
    expect(latest().close).toHaveBeenCalledTimes(1);
  });

  it('counts failed tries again from zero after the stream opens', () => {
    const { result } = renderHook(() => useJobEvents('j-1'));
    latest().fail(false);
    latest().fail(false);
    latest().open();
    latest().send(PROGRESS);
    latest().fail(false);
    latest().fail(false);
    expect(result.current).toMatchObject({ status: 'running', last: { type: 'progress' } });
    expect(latest().close).not.toHaveBeenCalled();
  });

  it('skips a data line that is not a job event', () => {
    const { result } = renderHook(() => useJobEvents('j-1'));
    latest().send('not json');
    latest().send({ type: 'paused' });
    expect(result.current).toMatchObject({ events: [], status: 'running' });
  });
});
