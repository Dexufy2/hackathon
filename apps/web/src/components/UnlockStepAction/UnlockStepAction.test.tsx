import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { ProjectResponse as Project } from '@civic/core';
import { UnlockStepAction } from './UnlockStepAction';

const AT = '2026-12-06T09:00:00.000Z';

/** A project with a confirmed reading and a population but no run yet: Test is the step to do next. */
function readyToTest(): Project {
  return {
    id: 'p1', name: 'SKAS 2026', createdAt: AT, isExample: false, suite: [], issues: [], retests: [], aiLog: [], approvals: [], runs: [],
    versions: [{ number: 1, model: {} as Project['versions'][number]['model'], editedClauseIds: [], confirmedAt: AT }],
    population: { mode: 'public', states: ['SWK'] },
  };
}

/** A project whose reading is not confirmed yet: Prepare is the step to do next. */
function unread(): Project {
  const project = readyToTest();
  return { ...project, population: undefined, versions: [{ ...project.versions[0], confirmedAt: undefined }] } as Project;
}

/** Draws the action on its own inside a router, as a locked step's message would. */
function drawFor(project: Project) {
  render(<RouterProvider router={createMemoryRouter([{ path: '*', element: <UnlockStepAction project={project} /> }])} />);
}

describe('UnlockStepAction', () => {
  it('gives a locked step a way to the step that unlocks it', () => {
    drawFor(readyToTest());
    expect(screen.getByRole('link', { name: 'Go to Test' })).toHaveAttribute('href', '/projects/p1/test');
  });

  it('sends an unread policy back to Prepare', () => {
    drawFor(unread());
    expect(screen.getByRole('link', { name: 'Go to Prepare' })).toHaveAttribute('href', '/projects/p1/prepare');
  });
});
