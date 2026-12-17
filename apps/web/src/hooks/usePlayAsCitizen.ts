import { useCallback } from 'react';
import { useNavigate } from 'react-router';

// The link from Civic Zero's own screens into Policy World (step 8, Explore): "Play as this citizen" opens the town
// with that test citizen already chosen. Only the citizen's id travels, in router state: never in the URL and never
// with their facts. It lives in hooks, not in the policyWorld feature, so a screen that links to the game never
// loads the game's code.

export interface PlayAsCitizenState { citizenId: string }

/** The Explore path for a project. */
export function explorePath(projectId: string): string {
  return `/projects/${encodeURIComponent(projectId)}/explore`;
}

/** Reads the citizen id a "Play as this citizen" link passed in router state, or undefined. */
export function playStateOf(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null) return undefined;
  const id = (state as Partial<PlayAsCitizenState>).citizenId;
  return typeof id === 'string' && id.length > 0 ? id : undefined;
}

/** Returns a function that opens Explore as one test citizen. */
export function usePlayAsCitizen(projectId: string): (citizenId: string) => void {
  const navigate = useNavigate();
  return useCallback(
    (citizenId: string) => {
      const state: PlayAsCitizenState = { citizenId };
      void navigate(explorePath(projectId), { state });
    },
    [navigate, projectId],
  );
}
