import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '@civic/core';
import { routes } from './routes';

const AT = '2026-12-06T09:00:00.000Z';
const fetchMock = vi.fn<typeof fetch>();
let projectAnswer: { status: number; body: unknown };

/** A project tested once with no issues: Prepare to Issues done, Refine and Retest locked, Report ready. */
function testedProject(): Project {
  return {
    id: 'p1', name: 'SKAS 2026', createdAt: AT, isExample: false, suite: [], issues: [], retests: [], aiLog: [], approvals: [],
    versions: [{ number: 1, model: {} as Project['versions'][number]['model'], editedClauseIds: [], confirmedAt: AT }],
    population: { mode: 'public', states: ['SWK'] },
    runs: [{
      id: 'r1', version: 1, status: 'done', rounds: 2, stopReason: '', startedAt: AT, costUsd: 0.12,
      journeys: [{ citizenId: 'H1', version: 1, outcome: 'route_open', steps: [] }],
      coverage: { total: 0, covered: 0, noData: 0, uncovered: [] },
    }],
  };
}

/** Answers the two calls the shell makes: the project and the spend. */
async function fakeApi(input: RequestInfo | URL): Promise<Response> {
  const url = String(input);
  if (url.endsWith('/api/spend')) return new Response(JSON.stringify({ spentUsd: 0.35, limitUsd: 10 }), { status: 200 });
  return new Response(JSON.stringify(projectAnswer.body), { status: projectAnswer.status });
}

/** Opens the app at one URL with an in-memory history. */
function openAt(url: string) {
  const router = createMemoryRouter(routes, { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  return router;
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
  fetchMock.mockImplementation(fakeApi);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('routes', () => {
  it('opens Home with no project: Prepare ready, the rest locked, and the spend pill', async () => {
    openAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Test a policy before it reaches people' })).toBeInTheDocument();
    expect(screen.getByText('No project open')).toBeInTheDocument();
    expect(screen.getByText('No policy yet')).toBeInTheDocument();
    // Home's own screen renders inside the shell, so Task 17 replaces only the home feature's HomeRoute.
    expect(screen.getByRole('main')).toContainElement(await screen.findByRole('heading', { level: 2, name: 'Home' }));
    expect(screen.queryByRole('link', { name: /Prepare/ })).not.toBeInTheDocument();
    expect(screen.getByText('Locked. Confirm the reading to unlock')).toBeInTheDocument();
    expect(await screen.findByText(/Spent so far/)).toHaveTextContent('Spent so far USD 0.35 of USD 10.00');
  });

  it('sends a bare project URL to the first step left to do, skipping locked ones', async () => {
    const router = openAt('/projects/p1');
    expect(await screen.findByRole('heading', { level: 2, name: 'Report' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/p1/report');
    expect(screen.getByRole('link', { name: 'Report You are here' })).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText(/Policy version/)).toHaveTextContent('Policy version 1');
  });

  it('opens a chosen issue on the Issues step', async () => {
    openAt('/projects/p1/issues/CZ-001');
    expect(await screen.findByRole('heading', { level: 2, name: 'Issues' })).toBeInTheDocument();
    expect(screen.getByText('Issue CZ-001')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Issues' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Issues You are here' })).toHaveAttribute('href', '/projects/p1/issues');
    expect(screen.getByText('Locked. Find an issue to unlock')).toBeInTheDocument();
  });

  it('keeps the list mounted when an issue opens, and the detail mounted when another issue opens', async () => {
    const router = openAt('/projects/p1/issues');
    const list = await screen.findByRole('heading', { level: 2, name: 'Issues' });
    expect(screen.queryByRole('heading', { level: 2, name: /^Issue CZ/ })).not.toBeInTheDocument();
    await act(() => router.navigate('/projects/p1/issues/CZ-001'));
    const detail = await screen.findByRole('heading', { level: 2, name: 'Issue CZ-001' });
    expect(screen.getByRole('heading', { level: 2, name: 'Issues' })).toBe(list);
    await act(() => router.navigate('/projects/p1/issues/CZ-002'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Issue CZ-002' })).toBe(detail);
    expect(screen.getByRole('heading', { level: 2, name: 'Issues' })).toBe(list);
    expect(screen.getByRole('link', { name: 'Issues You are here' })).toHaveAttribute('aria-current', 'step');
  });

  it.each([
    ['/', 'Home'],
    ['/projects/p1/prepare', 'Prepare'],
    ['/projects/p1/population', 'Population'],
    ['/projects/p1/test', 'Test'],
    ['/projects/p1/issues', 'Issues'],
    ['/projects/p1/issues/CZ-001', 'Issues'],
    ['/projects/p1/refine', 'Refine'],
    ['/projects/p1/retest', 'Retest'],
    ['/projects/p1/report', 'Report'],
  ])('renders %s as its feature door’s placeholder inside the shell', async (url, name) => {
    openAt(url);
    const heading = await screen.findByRole('heading', { level: 2, name });
    const main = screen.getByRole('main');
    expect(main).toContainElement(heading);
    expect(main).toHaveTextContent('This screen is coming next.');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it("says why a project can't open, and opens it on Try again", async () => {
    projectAnswer = { status: 404, body: { error: 'This project no longer exists.' } };
    openAt('/projects/p1/test');
    expect(await screen.findByText('This project no longer exists.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go back to your tests' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: /Prepare/ })).not.toBeInTheDocument();
    projectAnswer = { status: 200, body: testedProject() };
    await act(async () => screen.getByRole('button', { name: 'Try again' }).click());
    expect(await screen.findByRole('heading', { level: 2, name: 'Test' })).toBeInTheDocument();
  });

  it('sends an unknown URL home', () => {
    const router = openAt('/nowhere');
    expect(router.state.location.pathname).toBe('/');
  });
});
