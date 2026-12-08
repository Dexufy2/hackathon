import type { ProjectResponse as Project, Result } from '@civic/core';
import type { ProjectSummary } from '@domain/projects';
import { apiGet, apiSend } from './apiClient';
import { projectPath } from './apiPaths';

// Project routes: create a project or the ready-made SKAS 2026 example, list every project, or open one.

/** Creates an empty project with the officer's name for it; the API trims it and refuses an empty one. */
export function createProject(name: string): Promise<Result<Project>> {
  return apiSend<Project>('POST', '/api/projects', { name });
}

/** Creates a copy of the finished SKAS 2026 example, with no AI call. */
export function createExampleProject(): Promise<Result<Project>> {
  return apiSend<Project>('POST', '/api/projects/example');
}

/** Lists every saved project as id, name, createdAt and isExample. */
export function listProjects(): Promise<Result<ProjectSummary[]>> {
  return apiGet<ProjectSummary[]>('/api/projects');
}

/** Opens one project with everything saved in it. */
export function getProject(projectId: string): Promise<Result<Project>> {
  return apiGet<Project>(projectPath(projectId));
}

/** Removes a saved policy from the signed-in owner's workspace. */
export function deleteProject(projectId: string): Promise<Result<true>> {
  return apiSend<true>('POST', `${projectPath(projectId)}/delete`, {});
}
