import { useCallback, useMemo, useState } from 'react';
import { Outlet } from 'react-router';
import type { Mock } from 'vitest';
import { ok, type Project } from '@civic/core';
import type { ProjectOutletContext } from '@domain/projects';
import type { ShellStepStates } from '@domain/steps';

// The project shell as a step screen sees it in the route tests: the outlet context, with a reload that brings
// whatever the test says the API saved. routeTestKit.tsx holds the shared state and opens a step inside it.

/** What the fake shell reads: the project the API "saved", and the spies the screens call. */
export interface FakeShellState {
  saved: Project;
  reload: Mock<() => void>;
  setStatusLine: Mock<(text: string | null) => void>;
  setRunCostUsd: Mock<(usd: number | null, label?: string) => void>;
}

/** Hands a step screen the saved project, the step states and the spies through its <Outlet>. */
export function FakeShell({ state, steps }: { state: FakeShellState; steps: ShellStepStates }) {
  const [project, setProject] = useState(state.saved);
  const reload = useCallback(async () => {
    state.reload();
    setProject(state.saved);
    // The real reload draws the new project before it resolves, so the screen sees it first, as here.
    await new Promise((resolve) => setTimeout(resolve, 20));
    return ok(state.saved);
  }, [state]);
  const context = useMemo<ProjectOutletContext>(
    () => ({ project, reload, steps, setStatusLine: state.setStatusLine, setRunCostUsd: state.setRunCostUsd }),
    [project, reload, steps, state],
  );
  return <Outlet context={context} />;
}
