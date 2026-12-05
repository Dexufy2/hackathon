import { ok, type Project, type Result } from '@civic/core';
import { loadExampleTemplate } from '../../services/exampleStore.js';
import { createProject, updateProject } from '../../services/projectStore.js';

// The SKAS 2026 example: a finished project copied from the committed fixture, so it opens with no AI call.
// Each press makes a new project; the officer can change it without touching the fixture or another copy.

const EXAMPLE_NAME = 'SKAS 2026 example';

/** Fills a new project with the example's contents, keeping the new project's own id, name and creation time. */
function fillWithExample(project: Project, template: Project): Project {
  return { ...template, id: project.id, name: project.name, createdAt: project.createdAt, isExample: true };
}

/** Creates a new project holding a fresh copy of the example; makes no AI call. */
export async function createExample(): Promise<Result<Project>> {
  const template = await loadExampleTemplate();
  if (!template.ok) return template;
  const created = await createProject(EXAMPLE_NAME);
  if (!created.ok) return created;
  return updateProject(created.data.id, (project) => ok(fillWithExample(project, template.data)));
}
