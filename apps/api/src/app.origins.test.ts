import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Mirrors the dev stack: ALLOWED_ORIGINS lists the CloudFront origin and the Vercel dev origin.
// config reads the env when first imported, so the app is imported after the env is stubbed.
const CLOUDFRONT = 'https://d1234abcd.cloudfront.net';
const VERCEL_DEV = 'https://civic-zero-dev.vercel.app';
let app: typeof import('./app.js')['app'];
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-origins-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  vi.stubEnv('ALLOWED_ORIGINS', `${CLOUDFRONT},${VERCEL_DEV}`);
  vi.resetModules();
  app = (await import('./app.js')).app;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  vi.resetModules();
  await rm(dataDir, { recursive: true, force: true });
});

async function send(method: string, origin: string): Promise<Response> {
  return app.request('/api/projects', {
    method, body: JSON.stringify({ name: 'Origin check' }), headers: { 'content-type': 'application/json', origin },
  });
}
async function upload(origin: string): Promise<Response> {
  return app.request('/api/projects/p-missing/policy', { method: 'POST', body: new FormData(), headers: { origin } });
}

describe('app with several allowed origins', () => {
  it.each([CLOUDFRONT, VERCEL_DEV])('accepts JSON and multipart writes from %s', async (origin) => {
    expect((await send('POST', origin)).status).toBe(201);
    const form = await upload(origin);
    expect(form.status).toBe(400);
    expect(await form.json()).toEqual({ error: 'Please choose a policy file (.pdf, .docx, .txt, or .md) to upload.' });
  });

  it.each(['POST', 'PUT', 'PATCH'])('refuses %s from an unknown origin', async (method) => {
    const res = await send(method, 'https://evil.example');
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Origin denied' });
  });

  it.each(['https://evil.example', `${VERCEL_DEV}/`, 'https://civic-zero-dev.vercel.app.evil.example', 'http://civic-zero-dev.vercel.app'])(
    'refuses a multipart upload from %s', async (origin) => {
      expect((await upload(origin)).status).toBe(403);
    });

  it('answers CORS preflight with the requesting allowed origin only', async () => {
    const preflight = async (origin: string) => app.request('/api/projects', {
      method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' },
    });
    expect((await preflight(VERCEL_DEV)).headers.get('access-control-allow-origin')).toBe(VERCEL_DEV);
    expect((await preflight(CLOUDFRONT)).headers.get('access-control-allow-origin')).toBe(CLOUDFRONT);
    expect((await preflight('https://evil.example')).headers.get('access-control-allow-origin')).toBeNull();
  });
});
