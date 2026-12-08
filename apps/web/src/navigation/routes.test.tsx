import { act, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Issue, PolicyModel, Project } from '@civic/core';
import { routes } from './routes';

// The route table, drawn with the real shell and the real screens. Each case anchors on what the shell owns: the top
// bar's h1 (the step name), the main region a screen draws in, and the rail, whose locked steps say what unlocks them.
// The screens' own words belong to their own tests. The fake API answers every call a screen makes when it opens, so
// none of them throws: no saved tests, no running test, and a plain refusal for anything a case doesn't care about.

const AT = '2026-12-06T09:00:00.000Z';
const EMPTY_MODEL: PolicyModel = { family: 'household_cash_aid', clauses: [], readings: [], rules: [], questions: [] };
const NOT_HERE = 'Not part of this test.';
const fetchMock = vi.fn<typeof fetch>();
let projectAnswer: { status: number; body: unknown };
let listedIssues: Issue[];

/** A project tested once with no issues: Prepare to Issues done, Refine and Retest locked, Report ready. */
function testedProject(): Project {
  return {
    id: 'p1', name: 'SKAS 2026', createdAt: AT, isExample: false, suite: [], issues: [], retests: [], aiLog: [], approvals: [],
    versions: [{ number: 1, model: EMPTY_MODEL, editedClauseIds: [], confirmedAt: AT }],
    population: { mode: 'public', states: ['SWK'] },
    runs: [{
      id: 'r1', version: 1, status: 'done', rounds: 2, stopReason: '', startedAt: AT, costUsd: 0.12,
      journeys: [{ citizenId: 'H1', version: 1, outcome: 'route_open', steps: [] }],
      coverage: { total: 0, covered: 0, noData: 0, uncovered: [] },
    }],
  };
}

/** One issue as the issue list sends it, such as listed('CZ-001'). */
function listed(id: string): Issue {
  return {
    id, key: `10:${id}`, kind: 'no_route', severity: 'critical', type: 'confirmed', title: `Issue title ${id}`, clauseId: '10',
    witnessIds: [], firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }],
  };
}

/** Builds a JSON response with the given HTTP status. */
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Answers the shell's calls (the project and the spend) and the calls each screen makes when it opens. */
async function fakeApi(input: RequestInfo | URL): Promise<Response> {
  const path = new URL(String(input)).pathname;
  if (path === '/api/spend') return json({ spentUsd: 0.35, limitUsd: 10 });
  if (path === '/api/projects') return json([]);
  if (path === '/api/projects/p1') return json(projectAnswer.body, projectAnswer.status);
  if (path === '/api/projects/p1/runs/current') return json({ error: 'No test is running for this project.' }, 404);
  if (path === '/api/projects/p1/issues') return json({ issues: listedIssues });
  return json({ error: NOT_HERE }, 404);
}

/** Opens the app at one URL with an in-memory history. */
function openAt(url: string) {
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  return router;
}

/** Waits until a screen has drawn its own heading inside main, so its lazy door has loaded, and returns main. */
async function screenInMain(): Promise<HTMLElement> {
  const main = await screen.findByRole('main');
  await within(main).findAllByRole('heading', { level: 2 });
  return main;
}

// The shell and every screen load lazily. Loading their doors once up front keeps the first test from waiting on
// code that a busy test run is still preparing.
beforeAll(async () => {
  await Promise.all([
    import('@features/shell'), import('@features/home'), import('@features/prepare'), import('@features/population'),
    import('@features/testRun'), import('@features/issues'), import('@features/revisions'), import('@features/report'),
  ]);
}, 30_000);

beforeEach(() => {
  projectAnswer = { status: 200, body: testedProject() };
  listedIssues = [];
  fetchMock.mockImplementation(fakeApi);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('routes', () => {
  it('opens Home with no project: Workspace nav with Dashboard current, no Steps nav, no policy pill, and the spend pill', async () => {
    openAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.queryByText('Step 1 of 7')).not.toBeInTheDocument();
    expect(screen.queryByText('No policy check open')).not.toBeInTheDocument();
    expect(screen.queryByText('No policy yet')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Steps' })).not.toBeInTheDocument();
    const workspaceNav = screen.getByRole('navigation', { name: 'Workspace' });
    expect(within(workspaceNav).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    expect(within(workspaceNav).getByRole('link', { name: 'New Policy Check' })).toHaveAttribute('href', '/new');
    // Home's own screen renders inside the shell's main region.
    await screenInMain();
    expect((await within(screen.getByRole('banner')).findByText(/Spent so far/)).closest('p')).toHaveTextContent('Spent so far USD 0.35 of USD 10.00');
  });

  it('opens /new with Workspace nav marking New Policy Check current, and no policy pill', async () => {
    openAt('/new');
    expect(await screen.findByRole('heading', { level: 1, name: 'New Policy Check' })).toBeInTheDocument();
    const workspaceNav = screen.getByRole('navigation', { name: 'Workspace' });
    expect(within(workspaceNav).getByRole('link', { name: 'New Policy Check' })).toHaveAttribute('aria-current', 'page');
    expect(within(workspaceNav).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    expect(screen.queryByText('No policy yet')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Steps' })).not.toBeInTheDocument();
    await screenInMain();
  });

  it('renders Back to Workspace link, full policy check name, and StepNav inside /projects/:id/*', async () => {
    openAt('/projects/p1/prepare');
    expect(await screen.findByRole('heading', { level: 1, name: 'Review policy interpretation' })).toBeInTheDocument();
    const rail = screen.getByRole('link', { name: 'Back to Workspace' }).closest('[data-surface="rail"]') as HTMLElement;
    expect(rail).not.toBeNull();
    expect(within(rail).getByRole('link', { name: 'Back to Workspace' })).toHaveAttribute('href', '/');
    expect(within(rail).getByText('Open policy check')).toBeInTheDocument();
    expect(await within(rail).findByText('SKAS 2026')).toBeInTheDocument();
    expect(within(rail).getByRole('navigation', { name: 'Steps' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Workspace' })).not.toBeInTheDocument();
    await screenInMain();
  });

  it('sends a bare project URL to the first step left to do, skipping locked ones', async () => {
    const router = openAt('/projects/p1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Report' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/p1/report');
    expect(screen.getByRole('link', { name: 'Report Active' })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/Policy version/)).toHaveTextContent('Policy version 1');
    await screenInMain();
  });

  it('opens a chosen issue on the Issues step', async () => {
    openAt('/projects/p1/issues/CZ-001');
    expect(await screen.findByRole('heading', { level: 1, name: 'Policy issues' })).toBeInTheDocument();
    await screenInMain();
    expect(screen.getByRole('link', { name: 'Issues Active' })).toHaveAttribute('href', '/projects/p1/issues');
    expect(screen.getByText('Locked. Find an issue to unlock')).toBeInTheDocument();
  });

  it('draws an opened issue beside the list, and keeps the list mounted when another issue opens', async () => {
    listedIssues = [listed('CZ-001'), listed('CZ-002')];
    const router = openAt('/projects/p1/issues');
    const main = await screenInMain();
    const list = await within(main).findByRole('list', { name: '2 issues' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/projects/p1/issues/CZ-001'));
    // The fake API refuses the issue itself, so the detail settles on its "can't be opened" panel, under its own name.
    expect(await within(main).findByText(NOT_HERE)).toBeInTheDocument();
    expect(within(main).getByRole('heading', { level: 2, name: 'Issue CZ-001' })).toBeInTheDocument();
    await act(() => router.navigate('/projects/p1/issues/CZ-002'));
    expect(await within(main).findByText(NOT_HERE)).toBeInTheDocument();
    expect(within(main).getByRole('heading', { level: 2, name: 'Issue CZ-002' })).toBeInTheDocument();
    expect(within(main).getByRole('list', { name: '2 issues' })).toBe(list);
    expect(screen.getByRole('heading', { level: 1, name: 'Policy issues' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Issues Active' })).toHaveAttribute('aria-current', 'step');
  });

  it.each([
    ['/', 'Dashboard'],
    ['/new', 'New Policy Check'],
    ['/projects/p1/prepare', 'Review policy interpretation'],
    ['/projects/p1/population', 'Define your test population'],
    ['/projects/p1/issues', 'Policy issues'],
    ['/projects/p1/issues/CZ-001', 'Policy issues'],
    ['/projects/p1/report', 'Report'],
  ])('renders %s inside the shell, under the top bar’s %s', async (url, title) => {
    openAt(url);
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    await screenInMain();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('renders the Test screen inside the shell once it has asked for the running test', async () => {
    openAt('/projects/p1/test');
    expect(await screen.findByRole('heading', { level: 1, name: 'Simulation overview' })).toBeInTheDocument();
    const main = await screen.findByRole('main');
    expect(await within(main).findByRole('heading', { level: 2, name: 'No potential issues identified in what was tested' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => String(input).endsWith('/api/projects/p1/runs/current'))).toBe(true);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it.each([
    ['/projects/p1/refine', 'Review proposed amendments', 'Locked. Find an issue to unlock'],
    ['/projects/p1/retest', 'Policy improvement results', 'Locked. Change a clause to unlock'],
  ])('renders the locked step %s inside the shell, with the rail tooltip saying what unlocks it', async (url, title, unlockLine) => {
    openAt(url);
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    await screenInMain();
    expect(within(screen.getByRole('navigation')).getByRole('tooltip', { hidden: true, name: unlockLine })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it("says why a project can't open, and opens it on Try again", async () => {
    projectAnswer = { status: 404, body: { error: 'This project no longer exists.' } };
    openAt('/projects/p1/test');
    expect(await screen.findByText('This project no longer exists.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go back to your policy checks' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: /Prepare/ })).not.toBeInTheDocument();
    projectAnswer = { status: 200, body: testedProject() };
    await act(async () => screen.getByRole('button', { name: 'Try again' }).click());
    const main = screen.getByRole('main');
    expect(await within(main).findByRole('heading', { level: 2, name: 'No potential issues identified in what was tested' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Simulation overview' })).toBeInTheDocument();
  });

  it('sends an unknown URL home', () => {
    const router = openAt('/nowhere');
    expect(router.state.location.pathname).toBe('/');
  });
});
