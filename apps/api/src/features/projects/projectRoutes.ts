import { ok } from '@civic/core';
import { Hono } from 'hono';
import { createProject, listProjects, loadProject, updateProject } from '../../services/projectStore.js';
import { createExample } from './exampleSeed.js';
import { projectResponse } from '../../utils/projectResponse.js';

// Project routes: create a project or the ready-made example, list every project, or open one.

export const projectRoutes = new Hono();

/** Maps a failed store result to its HTTP status: bad input 400, unknown project 404, anything else 500. */
function statusFor(kind?: string): 400 | 404 | 500 {
  if (kind === 'invalid_input') return 400;
  return kind === 'not_found' ? 404 : 500;
}

/** Reads the project name from a request body, or an empty name when there is none. */
function readName(body: unknown): string {
  const name = (body as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : '';
}

projectRoutes.post('/', async (c) => {
  const created = await createProject(readName(await c.req.json().catch(() => null)));
  return created.ok ? c.json(projectResponse(created.data), 201) : c.json({ error: created.error }, statusFor(created.kind));
});

// The ready-made SKAS 2026 example, copied from the committed fixture with no AI call.
projectRoutes.post('/example', async (c) => {
  const created = await createExample();
  return created.ok ? c.json(projectResponse(created.data), 201) : c.json({ error: created.error }, statusFor(created.kind));
});

projectRoutes.get('/', async (c) => {
  const listed = await listProjects();
  return listed.ok ? c.json(listed.data) : c.json({ error: listed.error }, statusFor(listed.kind));
});

projectRoutes.get('/:id', async (c) => {
  const loaded = await loadProject(c.req.param('id'));
  return loaded.ok ? c.json(projectResponse(loaded.data)) : c.json({ error: loaded.error }, statusFor(loaded.kind));
});

projectRoutes.post('/:id/delete', async (c) => {
  const deleted = await updateProject(c.req.param('id'), (project) => ok({ ...project, deletedAt: new Date().toISOString() }));
  return deleted.ok || deleted.kind === 'not_found'
    ? c.json(true)
    : c.json({ error: deleted.error }, statusFor(deleted.kind));
});
