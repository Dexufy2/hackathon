import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ok, type ProjectResponse as Project } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import type { PlayAsCitizenState } from '@hooks/usePlayAsCitizen';
import { buildWorldData } from './data';
import { sideEffectProject } from './data/worldTestProjects';
import { ExploreRoute } from './ExploreRoute';

// "Play as this citizen" from Results: Explore opens already playing that test citizen, with one line saying which
// test citizen the town's made-up name stands for. The real screen and HUD run; only the WebGL engine is a stand-in.

const engine = vi.hoisted(() => ({
  startJourney: vi.fn(),
  setVersion: vi.fn(),
  setPaused: vi.fn(),
  focusCitizen: vi.fn(),
  getMinimap: vi.fn(() => ({ width: 100, height: 100, blocks: [], aidOffice: { x: 0, y: 0, w: 1, h: 1 }, player: null, citizens: [], stations: [], view: { yaw: 0, fov: 52 } })),
  destroy: vi.fn(),
}));

vi.mock('./engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./engine')>();
  return { ...actual, mount: vi.fn(async () => engine) };
});

const PICKER = 'Choose whose life to live';
const project = sideEffectProject() as unknown as Project;
const world = buildWorldData(sideEffectProject());

/** Renders Explore under a stand-in for the project shell, entered with the given router state. */
function renderExplore(state?: PlayAsCitizenState) {
  const context: ProjectOutletContext = {
    project,
    reload: vi.fn(async () => ok(project)),
    steps: { report: 'current' } as ProjectOutletContext['steps'],
    setStatusLine: vi.fn(),
  };
  const router = createMemoryRouter(
    [{ path: '/', element: <Outlet context={context} />, children: [{ index: true, element: <ExploreRoute /> }] }],
    { initialEntries: [{ pathname: '/', state }] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('ExploreRoute, Play as this citizen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens playing the citizen named in router state, with a line naming their test citizen id', async () => {
    const chosen = world.citizens[0]!;
    renderExplore({ citizenId: chosen.id });

    expect(screen.queryByRole('dialog', { name: PICKER })).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2, name: `${chosen.displayName}'s journey` }).length).toBeGreaterThan(0);
    expect(screen.getByText(`Playing test citizen ${chosen.id}, called ${chosen.displayName} in this town.`)).toBeInTheDocument();
    await waitFor(() => expect(engine.startJourney).toHaveBeenCalledWith(chosen.id, 'original'));
  });

  it('opens the usual picker, with no note and no error, when the id is not one of the town citizens', async () => {
    renderExplore({ citizenId: 'CZ-NOT-IN-TOWN' });

    expect(screen.getByRole('dialog', { name: PICKER })).toBeInTheDocument();
    expect(screen.queryByTestId('play-as-note')).not.toBeInTheDocument();
    await waitFor(() => expect(engine.setPaused).toHaveBeenCalled());
    expect(engine.startJourney).not.toHaveBeenCalled();
  });

  it('opens the picker with no state, and choosing someone there shows no Play as line', async () => {
    renderExplore();

    const picker = screen.getByRole('dialog', { name: PICKER });
    fireEvent.click(within(picker).getAllByRole('button', { name: /^Play as / })[0]!);

    expect(screen.queryByRole('dialog', { name: PICKER })).not.toBeInTheDocument();
    await waitFor(() => expect(engine.startJourney).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('play-as-note')).not.toBeInTheDocument();
  });

  it('starts at the picker again on a later visit to Explore without state', async () => {
    const chosen = world.citizens[0]!;
    const router = renderExplore({ citizenId: chosen.id });
    await waitFor(() => expect(engine.startJourney).toHaveBeenCalledWith(chosen.id, 'original'));

    await act(() => router.navigate('/'));

    expect(screen.getByRole('dialog', { name: PICKER })).toBeInTheDocument();
    expect(screen.queryByTestId('play-as-note')).not.toBeInTheDocument();
  });
});
