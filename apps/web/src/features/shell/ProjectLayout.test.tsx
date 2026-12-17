import { useLayoutEffect } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useOutletContext } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectResponse as Project, Result } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import { ProjectLayout } from './ProjectLayout';

const AT = '2026-12-06T09:00:00.000Z';
const fetchMock = vi.fn<typeof fetch>();
let projectAnswer: () => Promise<Response>;
let shown: ProjectOutletContext | null = null;

/** A project with a confirmed reading and a population but no run yet: Test is ready, Report is locked. */
function readyToTest(): Project {
  return {
    id: 'p1', name: 'SKAS 2026', createdAt: AT, isExample: false, suite: [], issues: [], retests: [], aiLog: [], approvals: [], runs: [],
    versions: [{ number: 1, model: {} as Project['versions'][number]['model'], editedClauseIds: [], confirmedAt: AT }],
    population: { mode: 'public', states: ['SWK'] },
  };
}

/** Answers the shell's project request using projectAnswer. */
async function fakeApi(_input: RequestInfo | URL): Promise<Response> {
  return projectAnswer();
}

/** A step screen for these tests: names the step it is and passes on the outlet context it was given. */
function TestScreen({ name, onContext }: { name: string; onContext: (context: ProjectOutletContext) => void }) {
  const outlet = useOutletContext<ProjectOutletContext>();
  useLayoutEffect(() => onContext(outlet), [outlet, onContext]);
  return <h2>{name}</h2>;
}

/** Keeps the context the screen on view was last given. */
function keepContext(context: ProjectOutletContext): void {
  shown = context;
}

/** Opens the project shell at one URL, with two stand-in step screens. */
function openAt(url: string) {
  const router = createMemoryRouter([{
    path: '/projects/:id',
    element: <ProjectLayout />,
    children: [
      { path: 'test', handle: { step: 'test' }, element: <TestScreen name="Test screen" onContext={keepContext} /> },
      { path: 'report', handle: { step: 'report' }, element: <TestScreen name="Report screen" onContext={keepContext} /> },
      {
        path: 'issues',
        handle: { step: 'issues' },
        element: <TestScreen name="Issues screen" onContext={keepContext} />,
        children: [{ path: ':issueId', element: null }],
      },
    ],
  }], { initialEntries: [url] });
  render(<RouterProvider router={router} />);
  return router;
}

/** The outlet context the screen on view was last given. */
function context(): ProjectOutletContext {
  if (!shown) throw new Error('No screen has rendered');
  return shown;
}

/** The top bar: the banner landmark that holds the title, the status line and the pills. */
function topBar(): HTMLElement {
  return screen.getByRole('banner');
}

beforeEach(() => {
  shown = null;
  projectAnswer = async () => new Response(JSON.stringify(readyToTest()), { status: 200 });
  fetchMock.mockImplementation(fakeApi);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('ProjectLayout', () => {
  it('shows the step names without state words or links while the project loads', () => {
    projectAnswer = () => new Promise(() => {});
    openAt('/projects/p1/test');
    const rail = screen.getByRole('navigation', { name: 'Steps' });
    expect(rail).toHaveAttribute('aria-busy', 'true');
    expect(within(rail).queryByText(/Locked/)).not.toBeInTheDocument();
    expect(within(rail).queryAllByRole('link')).toHaveLength(0);
  });

  it("puts a screen's status line in the top bar, with the project name as the default status", async () => {
    openAt('/projects/p1/test');
    await screen.findByRole('heading', { level: 2, name: 'Test screen' });
    expect(within(topBar()).getByText('SKAS 2026')).toBeInTheDocument();
    act(() => {
      context().setStatusLine('Testing version 1');
    });
    expect(within(topBar()).getByText('Testing version 1')).toBeInTheDocument();
    act(() => {
      context().setStatusLine(null);
    });
    expect(within(topBar()).getByText('SKAS 2026')).toBeInTheDocument();
  });

  it('clears the status when the step changes, and ignores a late call from the screen that has gone', async () => {
    const router = openAt('/projects/p1/test');
    await screen.findByRole('heading', { level: 2, name: 'Test screen' });
    const testScreen = context();
    act(() => {
      testScreen.setStatusLine('Testing version 1');
    });
    await act(() => router.navigate('/projects/p1/report'));
    await screen.findByRole('heading', { level: 2, name: 'Report screen' });
    expect(within(topBar()).getByText('SKAS 2026')).toBeInTheDocument();
    expect(within(topBar()).queryByText('Testing version 1')).not.toBeInTheDocument();
    act(() => context().setStatusLine('Summary not written yet'));
    act(() => testScreen.setStatusLine('Round 3 of 3'));
    expect(within(topBar()).queryByText('Round 3 of 3')).not.toBeInTheDocument();
    expect(within(topBar()).getByText('Summary not written yet')).toBeInTheDocument();
  });

  it('names the step and the policy check in the browser tab, and gives the tab back on leaving', async () => {
    const router = openAt('/projects/p1/test');
    await screen.findByRole('heading', { level: 2, name: 'Test screen' });
    expect(document.title).toBe('Test · SKAS 2026 · Civic Zero');
    await act(() => router.navigate('/projects/p1/report'));
    await screen.findByRole('heading', { level: 2, name: 'Report screen' });
    expect(document.title).toBe('Report · SKAS 2026 · Civic Zero');
  });

  it('opens each new step at the top of the page, but keeps the place when moving inside one step', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo');
    const router = openAt('/projects/p1/test');
    await screen.findByRole('heading', { level: 2, name: 'Test screen' });
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
    scrollTo.mockClear();
    await act(() => router.navigate('/projects/p1/issues'));
    await screen.findByRole('heading', { level: 2, name: 'Issues screen' });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await act(() => router.navigate('/projects/p1/issues/CZ-001'));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    scrollTo.mockRestore();
  });

  it('hands the screen every step state, so a locked step opened by URL can show its Locked state', async () => {
    openAt('/projects/p1/report');
    await screen.findByRole('heading', { level: 2, name: 'Report screen' });
    expect(context().steps).toMatchObject({ prepare: 'done', population: 'done', test: 'ready', report: 'locked' });
  });

  it("resolves reload with the project's answer, keeping the project on screen when the refresh fails", async () => {
    openAt('/projects/p1/test');
    await screen.findByRole('heading', { level: 2, name: 'Test screen' });
    projectAnswer = async () => new Response(JSON.stringify({ error: 'The project file could not be read.' }), { status: 500 });
    let answer: Result<Project> | undefined;
    await act(async () => { answer = await context().reload(); });
    expect(answer).toEqual({ ok: false, error: 'The project file could not be read.' });
    expect(screen.getByRole('heading', { level: 2, name: 'Test screen' })).toBeInTheDocument();
    projectAnswer = async () => new Response(JSON.stringify({ ...readyToTest(), name: 'SKAS 2027' }), { status: 200 });
    await act(async () => { answer = await context().reload(); });
    expect(answer).toMatchObject({ ok: true, data: { name: 'SKAS 2027' } });
  });
});
