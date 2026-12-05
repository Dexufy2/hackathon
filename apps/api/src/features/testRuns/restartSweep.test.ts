import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ok, type Run } from '@civic/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// config reads CIVIC_DATA_DIR when first imported, so the store and the sweep are imported after the env is stubbed.
let store: typeof import('../../services/projectStore.js');
let sweep: typeof import('./restartSweep.js');
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-sweep-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  store = await import('../../services/projectStore.js');
  sweep = await import('./restartSweep.js');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

/** A saved run in the given state. */
function runOf(id: string, status: Run['status'], stopReason = ''): Run {
  return {
    id, version: 1, status, rounds: 1, journeys: [], coverage: { total: 52, covered: 10, noData: 0, uncovered: [] },
    stopReason, startedAt: '2026-12-06T09:00:00.000Z', costUsd: 0.02,
  };
}

/** Saves a new project holding the given runs and gives its id. */
async function projectWith(runs: Run[]): Promise<string> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  await store.saveProject({ ...created.data, runs });
  return created.data.id;
}

/** Reads a saved project's runs. */
async function runsOf(id: string): Promise<Run[]> {
  const loaded = await store.loadProject(id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.data.runs;
}

/** When a project's file was last written. */
async function writtenAt(id: string): Promise<number> {
  return (await stat(join(dataDir, 'projects', `${id}.json`))).mtimeMs;
}

describe('stopRunsLeftRunning', () => {
  it('marks every run left running as stopped by the restart, and leaves the other runs as they were', async () => {
    const busy = await projectWith([runOf('run-1', 'done', '3 rounds done'), runOf('run-2', 'running')]);
    const alsoBusy = await projectWith([runOf('run-1', 'running')]);
    expect(await sweep.stopRunsLeftRunning()).toEqual(ok(2));
    expect(await runsOf(busy)).toEqual([
      runOf('run-1', 'done', '3 rounds done'),
      runOf('run-2', 'incomplete', 'Stopped when Civic Zero restarted. Press Resume to finish.'),
    ]);
    expect(await runsOf(alsoBusy)).toEqual([runOf('run-1', 'incomplete', sweep.RESTART_REASON)]);
  });

  it('saves nothing when no run is running', async () => {
    const idle = await projectWith([runOf('run-1', 'incomplete', 'Cancelled')]);
    const before = await writtenAt(idle);
    expect(await sweep.stopRunsLeftRunning()).toEqual(ok(0));
    expect(await writtenAt(idle)).toBe(before);
    expect(await runsOf(idle)).toEqual([runOf('run-1', 'incomplete', 'Cancelled')]);
  });
});
