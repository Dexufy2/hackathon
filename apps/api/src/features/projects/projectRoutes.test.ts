import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Project } from '@civic/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// config reads CIVIC_DATA_DIR when first imported, so the routes are imported after the env is stubbed.
let routes: typeof import('./projectRoutes.js')['projectRoutes'];
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-projects-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  routes = (await import('./projectRoutes.js')).projectRoutes;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

/** Creates a project through the route. */
async function postProject(body: unknown): Promise<Response> {
  return routes.request('/', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
}

describe('projectRoutes', () => {
  it('creates a project, lists it and opens it', async () => {
    const res = await postProject({ name: '  SKAS 2026  ' });
    expect(res.status).toBe(201);
    const created = (await res.json()) as Project;
    expect(created).toMatchObject({ name: 'SKAS 2026', versions: [], aiLog: [] });
    const list = (await (await routes.request('/')).json()) as { id: string }[];
    expect(list.map((p) => p.id)).toContain(created.id);
    const opened = await routes.request(`/${created.id}`);
    expect(opened.status).toBe(200);
    expect(await opened.json()).toEqual(created);
  });

  it('refuses a blank or missing name', async () => {
    for (const body of [{ name: '   ' }, {}, 'not json']) {
      const res = await postProject(body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'Give the project a name.' });
    }
  });

  it('returns 404 for an unknown project', async () => {
    const res = await routes.request('/p-missing');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'This project no longer exists.' });
  });
});
