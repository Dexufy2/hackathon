import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// config reads CIVIC_DATA_DIR when first imported, so the app is imported after the env is stubbed.
let app: typeof import('./app.js')['app'];
let dataDir: string;
const WEB_ORIGIN = 'http://localhost:5173';

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-app-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  app = (await import('./app.js')).app;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

/** Posts a multipart form, as a cross-site HTML form could, from the given origin. */
async function postForm(path: string, origin: string): Promise<Response> {
  return app.request(path, { method: 'POST', body: new FormData(), headers: { origin } });
}

describe('app', () => {
  it('refuses a form POST from another site before it reaches a route', async () => {
    const res = await postForm('/api/projects/p-missing/policy', 'https://evil.example');
    expect(res.status).toBe(403);
    const bodyless = await app.request('/api/projects/p-missing/policy/confirm', { method: 'POST', headers: { origin: 'https://evil.example' } });
    expect(bodyless.status).toBe(403);
  });

  it('lets the web app post', async () => {
    const res = await postForm('/api/projects/p-missing/policy', WEB_ORIGIN);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Please choose a policy file (.pdf, .docx, .txt, or .md) to upload.' });
    const bodyless = await app.request('/api/projects/p-missing/policy/confirm', { method: 'POST', headers: { origin: WEB_ORIGIN } });
    expect(bodyless.status).toBe(404);
  });

  it('mounts the project routes under /api/projects', async () => {
    const res = await app.request('/api/projects', {
      method: 'POST', body: JSON.stringify({ name: 'SKAS 2026' }), headers: { 'content-type': 'application/json', origin: WEB_ORIGIN },
    });
    expect(res.status).toBe(201);
    const listed = await app.request('/api/projects');
    expect(await listed.json()).toEqual([expect.objectContaining({ name: 'SKAS 2026' })]);
  });

  it('removes a policy from listings and blocks reopening it after deletion', async () => {
    const created = await app.request('/api/projects', {
      method: 'POST', body: JSON.stringify({ name: 'Policy to delete' }),
      headers: { 'content-type': 'application/json', origin: WEB_ORIGIN },
    });
    const { id } = await created.json() as { id: string };
    const path = `/api/projects/${id}`;
    const remove = () => app.request(`${path}/delete`, { method: 'POST', headers: { origin: WEB_ORIGIN } });
    expect((await remove()).status).toBe(200);
    expect((await remove()).status).toBe(200);
    expect((await app.request(path)).status).toBe(404);
    expect(await (await app.request('/api/projects')).json()).not.toEqual(expect.arrayContaining([expect.objectContaining({ id })]));
  });

  it('refuses a JSON body over 1 MB, also on the confirm route next to the policy upload', async () => {
    const huge = JSON.stringify({ name: 'x'.repeat(1024 * 1024) });
    for (const path of ['/api/projects', '/api/projects/p-missing/policy/confirm']) {
      const res = await app.request(path, { method: 'POST', body: huge, headers: { 'content-type': 'application/json', origin: WEB_ORIGIN } });
      expect(res.status).toBe(413);
      expect(await res.json()).toEqual({ error: 'Request body is too large.' });
    }
  });

  it('lets a JSON body of 600 KB of Tamil text, as long as 50 full edits, through to the route', async () => {
    const body = JSON.stringify({ name: 'த'.repeat(200_000) });
    const res = await app.request('/api/projects', { method: 'POST', body, headers: { 'content-type': 'application/json', origin: WEB_ORIGIN } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Keep the project name to 255 characters or fewer.' });
  });

  it('lets a 4 MB policy upload through to the route, and refuses an upload body over 4.5 MB', async () => {
    const upload = async (bytes: number) => {
      const form = new FormData();
      form.append('file', new File([new Uint8Array(bytes)], 'policy.pdf', { type: 'application/pdf' }));
      return app.request('/api/projects/p-missing/policy', { method: 'POST', body: form, headers: { origin: WEB_ORIGIN } });
    };
    const passed = await upload(4 * 1024 * 1024);
    expect(passed.status).toBe(404);
    const refused = await upload(4.5 * 1024 * 1024);
    expect(refused.status).toBe(413);
    expect(await refused.json()).toEqual({ error: 'This file is too large. The limit is 4 MB.' });
  });

  it('removes the browser spend endpoint', async () => {
    const res = await app.request('/api/spend');
    expect(res.status).toBe(404);
  });
});
