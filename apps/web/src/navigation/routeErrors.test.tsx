import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Project } from '@civic/core';
import { routes } from './routes';

// A screen whose code fails to load (a dropped connection, or a new version deployed while the app was open) must not
// leave a blank page. The Report door is made to fail here; every other door loads as usual.
vi.mock('./lazyDoors', async (importOriginal) => {
  const doors = await importOriginal<typeof import('./lazyDoors')>();
  const { lazy } = await import('react');
  return { ...doors, ReportRoute: lazy(() => Promise.reject(new Error('Failed to fetch dynamically imported module'))) };
});

const AT = '2026-12-06T09:00:00.000Z';
const project = {
  id: 'p1', name: 'SKAS 2026', createdAt: AT, isExample: false, suite: [], issues: [], retests: [], aiLog: [], approvals: [],
  versions: [{ number: 1, model: {}, editedClauseIds: [], confirmedAt: AT }],
  population: { mode: 'public', states: ['SWK'] },
  runs: [],
} as unknown as Project;

/** Answers the shell's two calls: the project and the spend. */
async function fakeApi(input: RequestInfo | URL): Promise<Response> {
  if (String(input).endsWith('/api/spend')) return new Response(JSON.stringify({ spentUsd: 0, limitUsd: 10 }), { status: 200 });
  return new Response(JSON.stringify(project), { status: 200 });
}

// The shell loads lazily; loading its door once up front keeps the test from waiting on code a busy run is preparing.
beforeAll(async () => {
  await import('@features/shell');
}, 30_000);

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(fakeApi));
  // React reports the caught error to the console as well; keep the test output clean.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a screen whose code fails to load', () => {
  it('shows a plain line and a Reload button in its place, inside the shell', async () => {
    render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/projects/p1/report'] })} />);
    const main = await screen.findByRole('main');
    expect(await within(main).findByText("This screen couldn't be shown. Reload the page to try again.")).toBeInTheDocument();
    expect(within(main).getByRole('button', { name: 'Reload the page' })).toHaveAttribute('type', 'button');
    // The shell stays: the rail still leads to every step.
    expect(screen.getByRole('link', { name: /Prepare/ })).toBeInTheDocument();
  });
});
