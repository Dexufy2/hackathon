import { useCallback, useEffect, useRef, useState } from 'react';
import { fail, type ProjectResponse as Project, type Result } from '@civic/core';
import { shellWords } from '@constants/copy';
import { getProject } from '@services/projectApi';

// One open project, loaded by id. A reload keeps the project on screen until the new copy arrives, so a screen's
// typed text survives it, and resolves with the API's answer so the caller can tell a failed refresh. An answer for a
// project the screen has left, or an older request, is not shown.

export interface ProjectState {
  project: Project | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<Result<Project>>;
}

interface Answer { projectId: string; project: Project | null; error: string | null }

/** Loads a project by id; loading is true only until the first answer for that id arrives. */
export function useProject(projectId: string | null): ProjectState {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const latestRequest = useRef(0);

  const load = useCallback(async (id: string): Promise<Result<Project>> => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    const result = await getProject(id);
    if (request === latestRequest.current) setAnswer((previous) => nextAnswer(previous, id, result));
    return result;
  }, []);

  useEffect(() => {
    if (projectId !== null) void load(projectId);
  }, [projectId, load]);

  const reload = useCallback(
    () => (projectId === null ? Promise.resolve(fail(shellWords.noProjectOpen)) : load(projectId)),
    [projectId, load],
  );
  const current = answer?.projectId === projectId ? answer : null;
  return { project: current?.project ?? null, loading: projectId !== null && current === null, error: current?.error ?? null, reload };
}

/** Turns an API answer into the hook's answer; a failed reload keeps the project already shown and adds the error. */
function nextAnswer(previous: Answer | null, projectId: string, result: Result<Project>): Answer {
  if (result.ok) return { projectId, project: result.data, error: null };
  const kept = previous?.projectId === projectId ? previous.project : null;
  return { projectId, project: kept, error: result.error };
}
