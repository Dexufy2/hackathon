import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useMemo, useState } from 'react';
import { createMemoryRouter, Outlet, RouterProvider, useParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, fixtureCitizens, fixtureModel, ok, runJourney, type Project, type Result, type Run } from '@civic/core';
import type { JobStarted } from '@domain/jobs';
import type { ProjectOutletContext } from '@domain/projects';
import { cancelJob, eventsUrl } from '@services/jobApi';
import { findRunJob, startTestRun } from '@services/runApi';
import { TestRunRoute } from './TestRunRoute';

// Every service is mocked and EventSource is a fake the test drives, so no test ever starts a real run.
vi.mock('@services/runApi', () => ({ startTestRun: vi.fn(), findRunJob: vi.fn(), getRun: vi.fn(), startDiscovery: vi.fn() }));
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

  /** Gives up on the server, as the browser does when the job is gone. */
  fail(): void {
    this.readyState = FakeEventSource.CLOSED;
    act(() => this.onerror?.(new Event('error')));
  }
}

/** The most recently opened fake stream. */
function latestStream(): FakeEventSource {
  const source = FakeEventSource.instances.at(-1);
  if (!source) throw new Error('No EventSource was opened');
  return source;
}

/** Waits for the given job's stream: the screen opens it in an effect just after the render that shows the job. */
async function streamFor(jobId: string): Promise<FakeEventSource> {
  await waitFor(() => expect(latestStream().url).toBe(eventsUrl(jobId)));
  return latestStream();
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
function projectWith(runs: Run[], id = 'p1'): Project {
  return {
    id, name: 'SKAS 2026 example', createdAt: '2026-12-06T08:00:00.000Z', isExample: true,
    versions: [{ number: 1, model: MODEL, confirmedAt: '2026-12-06T08:30:00.000Z', editedClauseIds: [] }],
    population: { mode: 'public', states: ['SWK'] }, suite: SUITE, runs, issues: [], retests: [], aiLog: [], approvals: [],
  };
}

/** One round's progress event, as the API's run loop sends it. */
function progress(round: number, citizensTested = 7) {
  return { type: 'progress', message: `Round ${round} done: ${citizensTested} citizens tested.`, data: { round, citizensTested, issues: { confirmed: 1, judgement: 0 }, coverage: COVERAGE, situationCells: [] } };
}

// What the fake shell's reload answers with next, per project; a test sets it before the API "saves". The shell
// starts from shellHolds when a test sets it, to play a shell that still holds an older copy of the project.
let saved: Project;
let savedOther: Project | undefined;
let shellHolds: Project | undefined;
const reloadSpy = vi.fn();
const setStatusLine = vi.fn();
const setRunCostUsd = vi.fn();

/** The project the API would give for an id now. */
function savedFor(id: string): Project {
  return id === savedOther?.id ? savedOther : saved;
}

/** The project shell as the Test screen sees it: the outlet context, with a reload that brings the saved project. */
function FakeShell({ locked = false }: { locked?: boolean }) {
  const { id = 'p1' } = useParams();
  const [projects, setProjects] = useState<Record<string, Project>>(() => ({ [id]: shellHolds ?? savedFor(id) }));
  const project = projects[id] ?? savedFor(id);
  const reload = useCallback(async () => {
    reloadSpy();
    const fresh = savedFor(id);
    setProjects((current) => ({ ...current, [id]: fresh }));
    return ok(fresh);
  }, [id]);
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

/** Makes the API's "which test is running?" answer with this job, or with none. */
function runningJob(jobId: string | null): void {
  vi.mocked(findRunJob).mockResolvedValue(ok(jobId === null ? null : { jobId }));
}

const realMatchMedia = window.matchMedia;

beforeEach(() => {
  FakeEventSource.instances = [];
  savedOther = undefined;
  shellHolds = undefined;
  window.sessionStorage.clear();
  runningJob(null);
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
  it("asks which test is running, then shows the latest saved run and puts its version and cost in the top bar", async () => {
    saved = projectWith([runOf()]);
    openTestStep();
    // The file's first render also warms up React and the map, which can pass the default 1 s on a busy machine.
    expect(await screen.findByText('Test finished. All situations tested.', undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(findRunJob).toHaveBeenCalledWith('p1');
    expect(screen.getByRole('button', { name: /^Under the income line, No app, no counter: 1 citizen, Blocked/ })).toBeInTheDocument();
    // The top bar is set in an effect, which can run just after the render findBy saw.
    await waitFor(() => expect(setStatusLine).toHaveBeenLastCalledWith('Testing version 1'));
    await waitFor(() => expect(setRunCostUsd).toHaveBeenLastCalledWith(0.12));
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('shows only a loading line while it asks, so an earlier run never shows as the current one', () => {
    vi.mocked(findRunJob).mockReturnValue(new Promise(() => {}));
    saved = projectWith([runOf()]);
    openTestStep();
    expect(screen.getByText('Loading')).toBeInTheDocument();
    expect(screen.queryByText('Test finished. All situations tested.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See issues' })).not.toBeInTheDocument();
  });

  it('follows the running job when the officer comes back while the shell still holds the earlier, finished run', async () => {
    const earlier = runOf({ status: 'done', rounds: 3 });
    shellHolds = projectWith([earlier]);
    saved = projectWith([earlier, runOf({ id: 'run-2', status: 'running', rounds: 1, costUsd: 0.05 })]);
    runningJob('j-7');
    openTestStep();
    expect(await screen.findByRole('button', { name: 'Stop test' })).toBeInTheDocument();
    await streamFor('j-7');
    expect(screen.getByRole('heading', { level: 2, name: 'Round 2 of 3: looking for edge cases' })).toBeInTheDocument();
    expect(screen.queryByText('Test finished. All situations tested.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See issues' })).not.toBeInTheDocument();
  });

  it("hides the earlier run when the API names a job whose new run isn't saved yet, as when the reload overtakes the save", async () => {
    const earlier = runOf({ status: 'done', rounds: 3 });
    shellHolds = projectWith([earlier]);
    saved = projectWith([earlier]);
    runningJob('j-7');
    openTestStep();
    expect(await screen.findByRole('button', { name: 'Stop test' })).toBeInTheDocument();
    await streamFor('j-7');
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 of 3: checking every combination' })).toBeInTheDocument();
    expect(screen.queryByText('Test finished. All situations tested.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See issues' })).not.toBeInTheDocument();
  });

  it('decides from the reloaded project when no test is running, though the shell still says one is', async () => {
    shellHolds = projectWith([runOf({ status: 'running' })]);
    saved = projectWith([runOf({ status: 'done' })]);
    openTestStep();
    expect(await screen.findByRole('button', { name: 'See issues' })).toBeInTheDocument();
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('opens the Issues step from See issues', async () => {
    saved = projectWith([runOf()]);
    openTestStep();
    await userEvent.click(await screen.findByRole('button', { name: 'See issues' }));
    expect(await screen.findByText('The issues screen')).toBeInTheDocument();
  });

  it('says what unlocks the step when it is locked', () => {
    saved = projectWith([]);
    openTestStep(true);
    expect(screen.getByText('Choose who to test to unlock.')).toBeInTheDocument();
  });

  it('Resume starts a new run, follows its job, hands focus to Stop, and reloads the project once events settle', async () => {
    const stopped = runOf({ status: 'incomplete', stopReason: 'Cancelled', journeys: [] });
    saved = projectWith([stopped]);
    vi.mocked(startTestRun).mockResolvedValue(ok({ jobId: 'j-9' }));
    openTestStep();
    expect(await screen.findByRole('alert')).toHaveTextContent('Cancelled');

    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'running', rounds: 0, journeys: [], costUsd: 0 })]);
    await userEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(startTestRun).toHaveBeenCalledWith('p1');
    await streamFor('j-9');
    expect(screen.queryByText('Cancelled')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 of 3: checking every combination' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop test' })).toHaveFocus());

    const calls = reloadSpy.mock.calls.length;
    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'running', costUsd: 0.05 })]);
    latestStream().open();
    latestStream().send(progress(1));
    expect(await screen.findByText(/^Siti, Sarawak: /)).toBeInTheDocument();
    expect(reloadSpy).toHaveBeenCalledTimes(calls + 1);
    expect(screen.getByText('Round 1 done: 7 citizens tested.')).toBeInTheDocument();
    await waitFor(() => expect(setRunCostUsd).toHaveBeenLastCalledWith(0.05));

    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'done', stopReason: '3 rounds done' })]);
    latestStream().send({ type: 'done', data: { runId: 'run-2' } });
    expect(await screen.findByRole('button', { name: 'See issues' })).toBeInTheDocument();
  });

  it('asks before stopping, cancels the job, keeps the question busy, then hands focus to Resume', async () => {
    saved = projectWith([runOf({ status: 'running' })]);
    runningJob('j-9');
    vi.mocked(cancelJob).mockResolvedValue(ok({ ok: true }));
    openTestStep();
    expect(await screen.findByRole('button', { name: 'Stop test' })).toBeInTheDocument();
    await streamFor('j-9');
    latestStream().open();
    latestStream().send(progress(1));

    await userEvent.click(screen.getByRole('button', { name: 'Stop test' }));
    const question = screen.getByRole('group', { name: 'Stop the test?' });
    expect(cancelJob).not.toHaveBeenCalled();
    await userEvent.click(within(question).getByRole('button', { name: 'Stop the test' }));
    expect(cancelJob).toHaveBeenCalledWith('j-9');
    expect(within(screen.getByRole('group', { name: 'Stop the test?' })).getByRole('button', { name: 'Stop the test' })).toHaveAttribute('aria-disabled', 'true');

    saved = projectWith([runOf({ status: 'incomplete', stopReason: 'Cancelled' })]);
    latestStream().send({ type: 'done', data: { runId: 'run-1' } });
    const resume = await screen.findByRole('button', { name: 'Resume' });
    expect(screen.queryByRole('group', { name: 'Stop the test?' })).not.toBeInTheDocument();
    await waitFor(() => expect(resume).toHaveFocus());
  });

  it("shows a refused Resume in the API's own words, and follows nothing", async () => {
    saved = projectWith([runOf({ status: 'incomplete', stopReason: 'Cancelled' })]);
    vi.mocked(startTestRun).mockResolvedValue(fail('A test is already running. Wait for it to finish.'));
    openTestStep();
    await userEvent.click(await screen.findByRole('button', { name: 'Resume' }));
    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain('A test is already running. Wait for it to finish.');
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it('follows the job Population hands over at once, hiding the last run until the new one is saved, and offers Stop', async () => {
    const earlier = runOf({ status: 'done', rounds: 3 });
    saved = projectWith([earlier]);
    const router = openTestStep(false, { jobId: 'j-5' });
    expect(latestStream().url).toBe(eventsUrl('j-5'));
    expect(findRunJob).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 2, name: 'Round 1 of 3: checking every combination' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See issues' })).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Stop test' })).toBeInTheDocument();
    await act(async () => {});
    expect(router.state.location.state).toBeNull();

    saved = projectWith([earlier, runOf({ id: 'run-2', status: 'running', costUsd: 0.05 })]);
    latestStream().open();
    latestStream().send(progress(1));
    expect(await screen.findByText(/^Siti, Sarawak: /)).toBeInTheDocument();
  });

  it('asks again when the officer comes back mid-run, and follows the job the API names', async () => {
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    const router = openTestStep(false, { jobId: 'j-5' });
    await act(() => router.navigate('/projects/p1/issues'));
    runningJob('j-5');
    await act(() => router.navigate('/projects/p1/test'));
    expect(await screen.findByRole('button', { name: 'Stop test' })).toBeInTheDocument();
    await waitFor(() => expect(FakeEventSource.instances.map((source) => source.url)).toEqual([eventsUrl('j-5'), eventsUrl('j-5')]));
  });

  it("falls back on the job this tab remembers when the API can't be asked and the run is still running", async () => {
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    const router = openTestStep(false, { jobId: 'j-5' });
    await act(() => router.navigate('/projects/p1/issues'));
    vi.mocked(findRunJob).mockResolvedValue(fail('The server could not be reached.', 'network'));
    await act(() => router.navigate('/projects/p1/test'));
    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(2));
    expect(latestStream().url).toBe(eventsUrl('j-5'));
  });

  it('forgets a remembered job once the API says no test is running', async () => {
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    const router = openTestStep(false, { jobId: 'j-5' });
    await act(() => router.navigate('/projects/p1/issues'));
    saved = projectWith([runOf({ status: 'done' })]);
    await act(() => router.navigate('/projects/p1/test'));
    expect(await screen.findByRole('button', { name: 'See issues' })).toBeInTheDocument();
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    vi.mocked(findRunJob).mockResolvedValue(fail('The server could not be reached.', 'network'));
    await act(() => router.navigate('/projects/p1/issues'));
    await act(() => router.navigate('/projects/p1/test'));
    await waitFor(() => expect(findRunJob).toHaveBeenCalledTimes(2));
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it('remembers the job Resume starts even when the officer leaves before the API answers', async () => {
    const stopped = runOf({ status: 'incomplete', stopReason: 'Cancelled' });
    saved = projectWith([stopped]);
    let answer: (started: Result<JobStarted>) => void = () => {};
    vi.mocked(startTestRun).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const router = openTestStep();
    await userEvent.click(await screen.findByRole('button', { name: 'Resume' }));
    await act(() => router.navigate('/projects/p1/issues'));
    saved = projectWith([stopped, runOf({ id: 'run-2', status: 'running' })]);
    await act(async () => answer(ok({ jobId: 'j-9' })));
    vi.mocked(findRunJob).mockResolvedValue(fail('The server could not be reached.', 'network'));
    await act(() => router.navigate('/projects/p1/test'));
    await waitFor(() => expect(latestStream().url).toBe(eventsUrl('j-9')));
  });

  it("keeps the saved run's progress when a returning screen replays the job, with one reload for the whole replay", async () => {
    saved = projectWith([runOf({ id: 'run-2', status: 'running', rounds: 2 })]);
    runningJob('j-7');
    openTestStep();
    expect(await screen.findByRole('button', { name: 'Stop test' })).toBeInTheDocument();
    await streamFor('j-7');
    const heading = () => screen.getByRole('heading', { level: 2, name: /^Round \d of 3/ });
    expect(heading()).toHaveTextContent('Round 3 of 3: looking for edge cases');
    const calls = reloadSpy.mock.calls.length;
    latestStream().open();
    latestStream().send(progress(1, 4));
    expect(heading()).toHaveTextContent('Round 3 of 3: looking for edge cases');
    expect(screen.queryByText('Round 1 done: 4 citizens tested.')).not.toBeInTheDocument();
    latestStream().send(progress(2));
    await waitFor(() => expect(reloadSpy).toHaveBeenCalledTimes(calls + 1));
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
    expect(reloadSpy).toHaveBeenCalledTimes(calls + 1);
    expect(heading()).toHaveTextContent('Round 3 of 3: looking for edge cases');
  });

  it('starts afresh for another project: nothing followed for the last one carries over', async () => {
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    savedOther = projectWith([runOf({ status: 'done' })], 'p2');
    const router = openTestStep(false, { jobId: 'j-5' });
    expect(latestStream().url).toBe(eventsUrl('j-5'));
    await act(() => router.navigate('/projects/p2/test'));
    expect(await screen.findByRole('button', { name: 'See issues' })).toBeInTheDocument();
    expect(findRunJob).toHaveBeenCalledWith('p2');
    expect(latestStream().close).toHaveBeenCalled();
    expect(FakeEventSource.instances).toHaveLength(1);
  });

  it('reloads every few seconds while a saved run is still running and no job is streaming', async () => {
    vi.useFakeTimers();
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    openTestStep();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole('heading', { level: 2, name: 'Round 2 of 3: looking for edge cases' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop test' })).not.toBeInTheDocument();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(reloadSpy).toHaveBeenCalledTimes(2);

    saved = projectWith([runOf({ status: 'done' })]);
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByRole('button', { name: 'See issues' })).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(9000));
    expect(reloadSpy).toHaveBeenCalledTimes(3);
  });

  it('says so when the connection is lost, keeps reloading the saved run, and keeps the job remembered', async () => {
    vi.useFakeTimers();
    saved = projectWith([runOf({ status: 'running', rounds: 1 })]);
    const router = openTestStep(false, { jobId: 'j-5' });
    await act(() => vi.advanceTimersByTimeAsync(0));
    latestStream().open();
    latestStream().fail();
    expect(screen.getByRole('alert')).toHaveTextContent('Lost touch with the server');
    expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(100));
    const calls = reloadSpy.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(2900));
    expect(reloadSpy).toHaveBeenCalledTimes(calls + 1);

    vi.mocked(findRunJob).mockResolvedValue(fail('The server could not be reached.', 'network'));
    await act(() => router.navigate('/projects/p1/issues'));
    await act(() => router.navigate('/projects/p1/test'));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(FakeEventSource.instances.map((source) => source.url)).toEqual([eventsUrl('j-5'), eventsUrl('j-5')]);
  });

  it('shows the verdict banner after a live run finishes without auto-redirecting, and opens Issues on click', async () => {
    vi.useFakeTimers();
    saved = projectWith([runOf({ status: 'done' })]);
    const savedRouter = openTestStep();
    await act(() => vi.advanceTimersByTimeAsync(3500));
    expect(savedRouter.state.location.pathname).toBe('/projects/p1/test');
    expect(screen.getByText('Version 1: No issues found in what we tested.')).toBeInTheDocument();
    expect(screen.getByText('Version 1: No issues found in what we tested.').closest('[role="status"]')).toBeNull();

    const liveRouter = openTestStep(false, { jobId: 'j-live' });
    await act(() => vi.advanceTimersByTimeAsync(0));
    latestStream().open();
    saved = projectWith([runOf({ id: 'run-live', status: 'done' })]);
    latestStream().send({ type: 'done', data: { runId: 'run-live' } });
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(
      screen.getAllByText('Version 1: No issues found in what we tested.').some((el) => el.closest('[role="status"]') !== null),
    ).toBe(true);

    // Never redirects automatically so the officer can preview the Test results first.
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(liveRouter.state.location.pathname).toBe('/projects/p1/test');

    vi.useRealTimers();
    await userEvent.setup().click(screen.getAllByRole('button', { name: 'Go to Report' }).at(-1)!);
    expect(liveRouter.state.location.pathname).toBe('/projects/p1/report');
  });
});
