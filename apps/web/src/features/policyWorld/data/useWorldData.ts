import { useMemo } from 'react';
import { useProject } from '@hooks/useProject';
import type { WorldData } from '../types';
import { buildWorldData } from './buildWorldData';

// Loads a project through the existing project route (GET /api/projects/:id, no AI call) and builds its world once
// per answer. Nothing new is asked of the API: the answer already holds the test suite and every version's rules.

export interface WorldDataState {
  world: WorldData | null;
  loading: boolean;
  error: string | null;
}

/** Gives the world of a project, null while it loads or when the project could not be opened. */
export function useWorldData(projectId: string | null): WorldDataState {
  const { project, loading, error } = useProject(projectId);
  const world = useMemo(() => (project ? buildWorldData(project) : null), [project]);
  return { world, loading, error };
}
