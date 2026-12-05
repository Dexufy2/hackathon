import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// config reads CIVIC_DATA_DIR and CIVIC_SPEND_LIMIT_USD when first imported, so the routes are imported after the env
// is stubbed. They are mounted at /api/spend as app.ts mounts them.
let api: Hono;
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-spend-routes-'));
  await writeFile(join(dataDir, 'spend.json'), JSON.stringify({ spentUsd: 1.25 }));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '20');
  const { spendRoutes } = await import('./index.js');
  api = new Hono().route('/api/spend', spendRoutes);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

describe('GET /api/spend', () => {
  it('gives the estimated AI spend so far and the limit', async () => {
    const res = await api.request('/api/spend');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ spentUsd: 1.25, limitUsd: 20 });
  });
});
