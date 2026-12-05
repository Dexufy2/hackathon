import { ok, type Result, type Run } from '@civic/core';
import { listProjects, loadProject, updateProject } from '../../services/projectStore.js';

// Jobs live in the API server's memory, so none survives a restart, and a run still saved as running when the server
// starts can never finish. main.ts runs this sweep once at start, before serving, so the Test screen shows such a
// run as stopped with Resume rather than as running forever.

export const RESTART_REASON = 'Stopped when Civic Zero restarted. Press Resume to finish.';

/** Marks every run left running by an earlier server as incomplete; gives how many runs it stopped. */
export async function stopRunsLeftRunning(): Promise<Result<number>> {
  const listed = await listProjects();
  if (!listed.ok) return listed;
  let stopped = 0;
  for (const { id } of listed.data) {
    const swept = await stopProjectRuns(id);
    if (!swept.ok) return swept;
    stopped += swept.data;
  }
  return ok(stopped);
}

/** Stops one project's running runs; a project with none is left as it is, not saved again. */
async function stopProjectRuns(projectId: string): Promise<Result<number>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const count = loaded.data.runs.filter((run) => run.status === 'running').length;
  if (count === 0) return ok(0);
  const saved = await updateProject(projectId, (project) => ok({ ...project, runs: project.runs.map(stopIfRunning) }));
  return saved.ok ? ok(count) : saved;
}

/** Gives a running run as stopped by the restart; any other run as it is. */
function stopIfRunning(run: Run): Run {
  return run.status === 'running' ? { ...run, status: 'incomplete', stopReason: RESTART_REASON } : run;
}
