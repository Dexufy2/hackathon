import { Hono } from 'hono';
import { createProject, listProjects, loadProject } from '../../services/projectStore.js';

// Project routes: create a project, list every project, or open one.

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
  return created.ok ? c.json(created.data, 201) : c.json({ error: created.error }, statusFor(created.kind));
});

projectRoutes.get('/', async (c) => {
  const listed = await listProjects();
  return listed.ok ? c.json(listed.data) : c.json({ error: listed.error }, statusFor(listed.kind));
});

projectRoutes.get('/:id', async (c) => {
  const loaded = await loadProject(c.req.param('id'));
  return loaded.ok ? c.json(loaded.data) : c.json({ error: loaded.error }, statusFor(loaded.kind));
});
