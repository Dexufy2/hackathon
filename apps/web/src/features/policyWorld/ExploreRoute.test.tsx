import { render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ok, type ProjectResponse as Project } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import type { WorldData } from './types';
import { skasWorldData } from './data/skasWorldFixture';
import { sideEffectProject } from './data/worldTestProjects';
import { ExploreRoute } from './ExploreRoute';
import { strings } from './story';

// The game itself needs a canvas, so a stand-in lists the residents and counts the route hands it.
vi.mock('./ExploreScreen', () => ({
  ExploreScreen: ({ world }: { world: WorldData }) => (
    <ul aria-label="residents" title={`${world.totals.original.eligible} eligible`}>
      {world.citizens.map((citizen) => <li key={citizen.id}>{citizen.displayName}</li>)}
    </ul>
  ),
}));

/** Renders Explore under a stand-in for the project shell, with Report open. */
function renderExplore(project: Project) {
  const context: ProjectOutletContext = {
    project,
    reload: vi.fn(async () => ok(project)),
    steps: { report: 'current' } as ProjectOutletContext['steps'],
    setStatusLine: vi.fn(),
  };
  const router = createMemoryRouter([{ path: '/', element: <Outlet context={context} />, children: [{ index: true, element: <ExploreRoute /> }] }]);
  return render(<RouterProvider router={router} />);
}

describe('ExploreRoute', () => {
  it('shows a plain empty state, never the SKAS town, for a project with no tested residents', () => {
    const project = { ...sideEffectProject(), suite: [] } as unknown as Project;
    renderExplore(project);

    expect(screen.getByText(strings('en')['empty.title'])).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Go to Test/ })).toHaveAttribute('href', '/projects/p-side-effect/test');
    expect(screen.queryByRole('list', { name: 'residents' })).not.toBeInTheDocument();
    expect(screen.queryByTitle(`${skasWorldData.totals.original.eligible} eligible`)).not.toBeInTheDocument();
    for (const citizen of skasWorldData.citizens) expect(screen.queryByText(citizen.displayName)).not.toBeInTheDocument();
  });

  it("walks the project's own residents when it has some", () => {
    renderExplore(sideEffectProject() as unknown as Project);

    const residents = screen.getByRole('list', { name: 'residents' });
    expect(residents.children.length).toBeGreaterThan(0);
    expect(residents.children.length).not.toBe(skasWorldData.citizens.length);
  });
});
