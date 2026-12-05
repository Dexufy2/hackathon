import { render, renderHook, screen } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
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

  it('fails loudly when a screen renders outside the project shell', () => {
    // React reports the thrown error to the console as well; keep the test output clean.
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useProjectOutlet(), { wrapper: MemoryRouter })).toThrow(
      'useProjectOutlet needs the project shell: render this screen under /projects/:id.',
    );
    quiet.mockRestore();
  });
});
