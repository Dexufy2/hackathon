import { render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Project } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import { useProjectOutlet } from './useProjectOutlet';

const project = { id: 'p1', name: 'SKAS 2026' } as Project;
const context: ProjectOutletContext = {
  project,
  reload: async () => ({ ok: true, data: project }),
  steps: {} as ProjectOutletContext['steps'],
  setStatusLine: () => {},
  setRunCostUsd: () => {},
};

/** Shows the name of the project the shell handed down. */
function ProjectName() {
  const { project } = useProjectOutlet();
  return <p>{project.name}</p>;
}

describe('useProjectOutlet', () => {
  it('reads the project the shell hands its step screens', () => {
    const router = createMemoryRouter(
      [{ path: '/', element: <Outlet context={context} />, children: [{ index: true, element: <ProjectName /> }] }],
      { initialEntries: ['/'] },
    );
    render(<RouterProvider router={router} />);
    expect(screen.getByText('SKAS 2026')).toBeInTheDocument();
  });
});
