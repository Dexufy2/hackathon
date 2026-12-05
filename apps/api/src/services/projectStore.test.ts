import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
});
