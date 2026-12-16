import { randomUUID } from 'node:crypto';
import { fail, ok, type AiCall, type Project, type Result } from '@civic/core';
import { config } from '../config/env.js';
import * as files from './fileProjects.js';
import { cloudProjects } from './cloudProjects.js';

export type { ProjectChange, ProjectSummary } from './fileProjects.js';
export type ProjectRepository = Pick<typeof files, 'loadProject' | 'saveProject' | 'updateProject' | 'listProjects'>;
const store: ProjectRepository = config.storage === 'aws' ? cloudProjects : files;
export const { loadProject, saveProject, updateProject, listProjects } = store;
// 255, the longest file name on Windows and macOS: the web names a project after its whole policy file name.
const MAX_PROJECT_NAME = 255;

/** Appends AI calls to a project's AI log through the queue, so spend is saved whatever else happens. */
export async function appendAiCalls(id: string, calls: AiCall[]): Promise<Result<true>> {
  if (calls.length === 0) return ok(true);
  const updated = await updateProject(id, (project) => ok({ ...project, aiLog: [...project.aiLog, ...calls] }));
  return updated.ok ? ok(true) : updated;
}

/** Creates and saves an empty project with a fresh id; its trimmed name must be 1 to 255 characters. */
export async function createProject(name: string): Promise<Result<Project>> {
  const trimmed = name.trim();
  if (!trimmed) return fail('Give the project a name.', 'invalid_input');
  if (trimmed.length > MAX_PROJECT_NAME) return fail('Keep the project name to 255 characters or fewer.', 'invalid_input');
  const project: Project = {
    id: `p-${randomUUID()}`, name: trimmed, createdAt: new Date().toISOString(), isExample: false,
    versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [],
  };
  const saved = await saveProject(project);
  return saved.ok ? ok(project) : saved;
}
