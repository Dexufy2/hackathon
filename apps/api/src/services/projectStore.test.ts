import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fail, ok, type AiCall } from '@civic/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// config reads CIVIC_DATA_DIR when first imported, so the store is imported after the env is stubbed.
let store: typeof import('./projectStore.js');
let dataDir: string;
const NOT_FOUND = { ok: false, error: 'This project no longer exists.', kind: 'not_found' };

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-store-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  store = await import('./projectStore.js');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

describe('projectStore', () => {
  it('round-trips a project', async () => {
    const created = await store.createProject('SKAS 2026');
    if (!created.ok) throw new Error(created.error);
    expect(created.data).toMatchObject({ name: 'SKAS 2026', isExample: false, versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [] });
    const edited = { ...created.data, pdfName: 'policy.pdf' };
    expect(await store.saveProject(edited)).toEqual({ ok: true, data: true });
    expect(await store.loadProject(edited.id)).toEqual({ ok: true, data: edited });
  });

  it('returns a not-found error for a missing id', async () =>
    expect(await store.loadProject('nope')).toEqual(NOT_FOUND));

  it('treats an id that could escape the data folder as not found', async () => {
    expect(await store.loadProject('../../package')).toEqual(NOT_FOUND);
    const created = await store.createProject('Escape');
    if (!created.ok) throw new Error(created.error);
    expect(await store.saveProject({ ...created.data, id: '../evil' })).toEqual(NOT_FOUND);
  });

  it('refuses a blank project name', async () =>
    expect(await store.createProject('   ')).toMatchObject({ ok: false, kind: 'invalid_input' }));

  it('accepts a 255-character name, as long as any file name, and refuses a longer one', async () => {
    expect(await store.createProject(` ${'a'.repeat(255)} `)).toMatchObject({ ok: true, data: { name: 'a'.repeat(255) } });
    expect(await store.createProject('a'.repeat(256)))
      .toEqual({ ok: false, error: 'Keep the project name to 255 characters or fewer.', kind: 'invalid_input' });
  });

  it('reads a wrong-shaped project file as damaged, and the list skips it', async () => {
    const good = await store.createProject('Still listed');
    if (!good.ok) throw new Error(good.error);
    const dir = join(dataDir, 'projects');
    await writeFile(join(dir, 'p-null.json'), 'null', 'utf8');
    await writeFile(join(dir, 'p-empty.json'), '{}', 'utf8');
    await writeFile(join(dir, 'p-broken.json'), '{"id": "p-broken"', 'utf8');
    const damaged = { ok: false, error: 'This project file is damaged.', kind: 'damaged' };
    expect(await store.loadProject('p-null')).toEqual(damaged);
    expect(await store.loadProject('p-empty')).toEqual(damaged);
    expect(await store.loadProject('p-broken')).toEqual(damaged);
    const listed = await store.listProjects();
    if (!listed.ok) throw new Error(listed.error);
    expect(listed.data.map((p) => p.id)).toContain(good.data.id);
    expect(listed.data.every((p) => !['p-null', 'p-empty', 'p-broken'].includes(p.id))).toBe(true);
  });

  it('lists saved projects as summaries and leaves no temp files', async () => {
    const created = await store.createProject('Listed');
    if (!created.ok) throw new Error(created.error);
    const listed = await store.listProjects();
    if (!listed.ok) throw new Error(listed.error);
    expect(listed.data).toContainEqual({ id: created.data.id, name: 'Listed', createdAt: created.data.createdAt, isExample: false });
    const files = await readdir(join(dataDir, 'projects'));
    expect(files.every((f) => f.endsWith('.json'))).toBe(true);
  });

  /** Creates a saved project or fails the test. */
  async function created(name: string) {
    const made = await store.createProject(name);
    if (!made.ok) throw new Error(made.error);
    return made.data;
  }

  /** Builds a priced AI call with the given purpose. */
  function call(purpose: string): AiCall {
    return { id: `ai-${purpose}`, purpose, modelId: 'test-model', inputTokens: 1, outputTokens: 1, latencyMs: 1, costUsd: 0.001, output: null, at: '2026-12-05T00:00:00.000Z' };
  }

  it('lands every one of many concurrent updates to one project', async () => {
    const project = await created('Busy');
    const purposes = Array.from({ length: 10 }, (_, i) => `call ${i}`);
    const results = await Promise.all(purposes.map((purpose) =>
      store.updateProject(project.id, (fresh) => ok({ ...fresh, aiLog: [...fresh.aiLog, call(purpose)] }))));
    expect(results.every((r) => r.ok)).toBe(true);
    const saved = await store.loadProject(project.id);
    expect(saved.ok && saved.data.aiLog.map((c) => c.purpose).sort()).toEqual([...purposes].sort());
  });

  it('saves nothing when the change fails, and returns its failure', async () => {
    const project = await created('Unchanged');
    const r = await store.updateProject(project.id, () => fail('This policy is already confirmed.', 'conflict'));
    expect(r).toEqual({ ok: false, error: 'This policy is already confirmed.', kind: 'conflict' });
    expect(await store.loadProject(project.id)).toEqual({ ok: true, data: project });
  });

  it('returns a failure for a throwing change, and the next update still lands', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const project = await created('Throws');
    const thrown = await store.updateProject(project.id, () => { throw new Error('boom'); });
    expect(thrown).toMatchObject({ ok: false, kind: 'unknown' });
    const next = await store.updateProject(project.id, (fresh) => ok({ ...fresh, pdfName: 'after.pdf' }));
    expect(next).toMatchObject({ ok: true, data: { pdfName: 'after.pdf' } });
    logged.mockRestore();
  });

  it('appends AI calls through the queue, and saves nothing for none', async () => {
    const project = await created('Spend');
    expect(await store.appendAiCalls(project.id, [])).toEqual({ ok: true, data: true });
    expect(await store.appendAiCalls(project.id, [call('a'), call('b')])).toEqual({ ok: true, data: true });
    const saved = await store.loadProject(project.id);
    expect(saved.ok && saved.data.aiLog.map((c) => c.purpose)).toEqual(['a', 'b']);
    expect(await store.appendAiCalls('p-missing', [call('c')])).toMatchObject({ ok: false, kind: 'not_found' });
  });
});
