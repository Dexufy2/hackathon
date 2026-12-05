import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useMemo, useState } from 'react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, fixtureCitizens, fixtureModel, ok, runJourney, type Project, type Run } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import { cancelJob, eventsUrl } from '@services/jobApi';
import { startTestRun } from '@services/runApi';
import { TestRunRoute } from './TestRunRoute';

// Every service is mocked and EventSource is a fake the test drives, so no test ever starts a real run.
vi.mock('@services/runApi', () => ({ startTestRun: vi.fn(), getRun: vi.fn(), startDiscovery: vi.fn() }));
vi.mock('@services/jobApi', async (importOriginal) => ({ ...(await importOriginal<typeof import('@services/jobApi')>()), cancelJob: vi.fn() }));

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

  /** Delivers one event from the server. */
  send(data: unknown): void {
    act(() => this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(data) })));
  }
}

/** The most recently opened fake stream. */
function latestStream(): FakeEventSource {
  const source = FakeEventSource.instances.at(-1);
  if (!source) throw new Error('No EventSource was opened');
  return source;
}

const MODEL = fixtureModel(['app']);
const SUITE = fixtureCitizens();
const COVERAGE = { total: 52, covered: 46, noData: 5, uncovered: [] };

/** A saved run of version 1 over the whole fixture suite. */
function runOf(change: Partial<Run> = {}): Run {
  return {
    id: 'run-1', version: 1, status: 'done', rounds: 1, journeys: SUITE.map((citizen) => runJourney(MODEL, 1, citizen)),
    coverage: COVERAGE, stopReason: 'All situations tested', startedAt: '2026-12-06T09:00:00.000Z', costUsd: 0.12, ...change,
  };
}

/** A project of version 1 whose runs are the given ones. */
function projectWith(runs: Run[]): Project {
  return {
    id: 'p1', name: 'SKAS 2026 example', createdAt: '2026-12-06T08:00:00.000Z', isExample: true,
    versions: [{ number: 1, model: MODEL, confirmedAt: '2026-12-06T08:30:00.000Z', editedClauseIds: [] }],
    population: { mode: 'public', states: ['SWK'] }, suite: SUITE, runs, issues: [], retests: [], aiLog: [], approvals: [],
  };
}

// What the fake shell's reload answers with next; a test sets it before the API "saves".
let saved: Project;
const reloadSpy = vi.fn();
const setStatusLine = vi.fn();
const setRunCostUsd = vi.fn();

/** The project shell as the Test screen sees it: the outlet context, with a reload that brings the saved project. */
function FakeShell({ locked = false }: { locked?: boolean }) {
  const [project, setProject] = useState(saved);
  const reload = useCallback(async () => {
    reloadSpy();
    setProject(saved);
    return ok(saved);
  }, []);
  const context = useMemo<ProjectOutletContext>(() => ({
    project,
    reload,
    steps: { prepare: 'done', population: 'done', test: locked ? 'locked' : 'current', issues: 'ready', refine: 'locked', retest: 'locked', report: 'ready' },
    setStatusLine,
    setRunCostUsd,
  }), [project, reload, locked]);
  return <Outlet context={context} />;
}

/** Opens the Test step of project p1 inside the fake shell, with the history state another step may hand over. */
function openTestStep(locked = false, state?: unknown) {
  const router = createMemoryRouter(
    [{
      path: '/projects/:id',
      element: <FakeShell locked={locked} />,
      children: [{ path: 'test', element: <TestRunRoute /> }, { path: 'issues', element: <p>The issues screen</p> }],
    }],
    { initialEntries: [{ pathname: '/projects/p1/test', state }] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const realMatchMedia = window.matchMedia;

beforeEach(() => {
  FakeEventSource.instances = [];
  window.sessionStorage.clear();
  vi.stubGlobal('EventSource', FakeEventSource);
  // The Situation Map's motion asks matchMedia when a cell changes; jsdom has none.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: realMatchMedia });
});

describe('TestRunRoute', () => {
  it("shows the latest saved run and puts its version and cost in the top bar", () => {
    saved = projectWith([runOf()]);
    openTestStep();
    expect(screen.getByText('Test finished. All situations tested.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Under the income line, No app, no counter: 1 citizen, Blocked/ })).toBeInTheDocument();
    expect(setStatusLine).toHaveBeenLastCalledWith('Testing version 1');
    expect(setRunCostUsd).toHaveBeenLastCalledWith(0.12);
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('opens the Issues step from See issues', async () => {
    saved = projectWith([runOf()]);
    openTestStep();
    await userEvent.click(screen.getByRole('button', { name: 'See issues' }));
    expect(await screen.findByText('The issues screen')).toBeInTheDocument();
  });

  it('says what unlocks the step when it is locked', () => {
    saved = projectWith([]);
    openTestStep(true);
    expect(screen.getByText('Choose who to test to unlock.')).toBeInTheDocument();
  });

  it('Resume starts a new run, follows its job and reloads the project after each event', async () => {
    const stopped = runOf({ status: 'incomplete', stopReason: 'Cancelled', journeys: [] });
    saved = projectWith([stopped]);
    vi.mocked(startTestRun).mockResolvedValue(ok({ jobId: 'j-9' }));
    openTestStep();
    expect(screen.getByRole('alert')).toHaveTextContent('Cancelled');

    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'running', rounds: 0, journeys: [], costUsd: 0 })]);
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(startTestRun).toHaveBeenCalledWith('p1');
    expect(latestStream().url).toBe(eventsUrl('j-9'));
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 of 3: checking every combination' })).toBeInTheDocument();

    const calls = reloadSpy.mock.calls.length;
    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'running', costUsd: 0.05 })]);
    latestStream().open();
    latestStream().send({ type: 'progress', message: 'Round 1 done: 7 citizens tested.', data: { round: 1, citizensTested: 7, issues: { confirmed: 1, judgement: 0 }, coverage: COVERAGE, situationCells: [] } });
    expect(reloadSpy.mock.calls.length).toBeGreaterThan(calls);
    expect(await screen.findByText('Kong Ah Seng, Sarawak: Blocked at clause 10.')).toBeInTheDocument();
    expect(screen.getByText('Round 1 done: 7 citizens tested.')).toBeInTheDocument();
    expect(setRunCostUsd).toHaveBeenLastCalledWith(0.05);

    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'done', stopReason: '3 rounds done' })]);
    latestStream().send({ type: 'done', data: { runId: 'run-2' } });
    expect(await screen.findByRole('button', { name: 'See issues' })).toBeInTheDocument();
  });

  it("asks before stopping, then cancels the followed job and keeps the question busy until it stops", async () => {
    const stopped = runOf({ status: 'incomplete', stopReason: 'Cancelled' });
    saved = projectWith([stopped]);
    vi.mocked(startTestRun).mockResolvedValue(ok({ jobId: 'j-9' }));
    vi.mocked(cancelJob).mockResolvedValue(ok({ ok: true }));
    openTestStep();
    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'running' })]);
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    latestStream().open();
    latestStream().send({ type: 'progress', message: 'Round 1 done: 7 citizens tested.', data: { round: 1, citizensTested: 7, issues: { confirmed: 1, judgement: 0 }, coverage: COVERAGE, situationCells: [] } });

    await userEvent.click(await screen.findByRole('button', { name: 'Stop test' }));
    const question = screen.getByRole('group', { name: 'Stop the test?' });
    expect(cancelJob).not.toHaveBeenCalled();
    await userEvent.click(within(question).getByRole('button', { name: 'Stop the test' }));
    expect(cancelJob).toHaveBeenCalledWith('j-9');
    expect(within(screen.getByRole('group', { name: 'Stop the test?' })).getByRole('button', { name: 'Stop the test' })).toHaveAttribute('aria-disabled', 'true');

    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'incomplete', stopReason: 'Cancelled' })]);
    latestStream().send({ type: 'done', data: { runId: 'run-2' } });
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Stop the test?' })).not.toBeInTheDocument();
  });

  it("shows a refused Resume in the API's own words, and follows nothing", async () => {
    saved = projectWith([runOf({ status: 'incomplete', stopReason: 'Cancelled' })]);
    vi.mocked(startTestRun).mockResolvedValue(fail('A test is already running. Wait for it to finish.', 'conflict'));
    openTestStep();
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain('A test is already running. Wait for it to finish.');
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('follows the job Population hands over, hiding the last run until the new one is saved, and offers Stop', async () => {
    const earlier = runOf({ status: 'done', rounds: 3 });
    saved = projectWith([earlier]);
    const router = openTestStep(false, { jobId: 'j-5' });
    expect(latestStream().url).toBe(eventsUrl('j-5'));
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 of 3: checking every combination' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See issues' })).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop test' })).toBeInTheDocument();
    await act(async () => {});
    expect(router.state.location.state).toBeNull();

    saved = projectWith([earlier, runOf({ id: 'run-2', status: 'running', costUsd: 0.05 })]);
    latestStream().open();
    latestStream().send({ type: 'progress', message: 'Round 1 done: 7 citizens tested.', data: { round: 1, citizensTested: 7, issues: { confirmed: 1, judgement: 0 }, coverage: COVERAGE, situationCells: [] } });
    expect(await screen.findByText('Kong Ah Seng, Sarawak: Blocked at clause 10.')).toBeInTheDocument();
  });

  it('picks the job up again when the officer leaves the step and comes back while the run is running', async () => {
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    const router = openTestStep(false, { jobId: 'j-5' });
    await act(() => router.navigate('/projects/p1/issues'));
    expect(screen.getByText('The issues screen')).toBeInTheDocument();
    await act(() => router.navigate('/projects/p1/test'));
    expect(FakeEventSource.instances.map((source) => source.url)).toEqual([eventsUrl('j-5'), eventsUrl('j-5')]);
    expect(await screen.findByRole('button', { name: 'Stop test' })).toBeInTheDocument();
  });

  it('leaves a remembered job alone once the saved run is no longer running', async () => {
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    const router = openTestStep(false, { jobId: 'j-5' });
    await act(() => router.navigate('/projects/p1/issues'));
    saved = projectWith([runOf({ status: 'done' })]);
    openTestStep();
    expect(await screen.findByRole('button', { name: 'See issues' })).toBeInTheDocument();
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it('reloads every few seconds while a saved run is still running and its job cannot be followed', () => {
    vi.useFakeTimers();
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    openTestStep();
    expect(screen.getByRole('heading', { level: 2, name: 'Round 2 of 3: looking for edge cases' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop test' })).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(3000));
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    saved = projectWith([runOf({ status: 'done' })]);
    act(() => vi.advanceTimersByTime(3000));
    expect(screen.getByRole('button', { name: 'See issues' })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(9000));
    expect(reloadSpy).toHaveBeenCalledTimes(2);
  });
});
