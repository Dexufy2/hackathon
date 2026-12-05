import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// config reads CIVIC_DATA_DIR and CIVIC_SPEND_LIMIT_USD when first imported, and the ledger keeps its total in memory,
// so each test stubs the env and imports a fresh ledger. A second fresh import stands in for an app restart.
type Ledger = typeof import('./spendLedger.js');
let dataDir: string;
let logged: ReturnType<typeof vi.spyOn>;

/** Imports a fresh copy of the ledger and config, as a restarted app would. */
async function freshLedger(): Promise<Ledger> {
  vi.resetModules();
  return import('./spendLedger.js');
}

/** Reads the saved total straight from spend.json. */
async function savedTotal(): Promise<number> {
  return (JSON.parse(await readFile(join(dataDir, 'spend.json'), 'utf8')) as { spentUsd: number }).spentUsd;
}

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-spend-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  logged.mockRestore();
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

describe('spendLedger', () => {
  it('counts a missing spend file as nothing spent', async () => {
    const ledger = await freshLedger();
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 0 });
  });

  it('adds each record to the running total and saves it to spend.json', async () => {
    const ledger = await freshLedger();
    expect(await ledger.recordSpend(0.25)).toEqual({ ok: true, data: 0.25 });
    const second = await ledger.recordSpend(0.5);
    expect(second.ok && second.data).toBeCloseTo(0.75, 10);
    expect((await ledger.spentSoFar()).ok).toBe(true);
    expect(await savedTotal()).toBeCloseTo(0.75, 10);
  });

  it('keeps the total across a restart', async () => {
    await (await freshLedger()).recordSpend(1.5);
    const restarted = await freshLedger();
    expect(await restarted.spentSoFar()).toEqual({ ok: true, data: 1.5 });
  });

  it('reads the saved total only once', async () => {
    await writeFile(join(dataDir, 'spend.json'), JSON.stringify({ spentUsd: 2 }));
    const ledger = await freshLedger();
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 2 });
    await writeFile(join(dataDir, 'spend.json'), JSON.stringify({ spentUsd: 7 }));
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 2 });
  });

  it('counts a damaged spend file as the whole limit and logs it once', async () => {
    await writeFile(join(dataDir, 'spend.json'), '{ not json');
    const ledger = await freshLedger();
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 10 });
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 10 });
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it('counts a spend file with a total that is not a usable number as the whole limit', async () => {
    await writeFile(join(dataDir, 'spend.json'), JSON.stringify({ spentUsd: -3 }));
    const ledger = await freshLedger();
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 10 });
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it('never loses an update when records run at the same time', async () => {
    const ledger = await freshLedger();
    const results = await Promise.all(Array.from({ length: 25 }, () => ledger.recordSpend(0.04)));
    expect(results.every((r) => r.ok)).toBe(true);
    const total = await ledger.spentSoFar();
    expect(total.ok && total.data).toBeCloseTo(1, 10);
    expect(await savedTotal()).toBeCloseTo(1, 10);
  });

  it('waits for a record still being saved before giving the total', async () => {
    const ledger = await freshLedger();
    const recording = ledger.recordSpend(0.5);
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 0.5 });
    await recording;
    await ledger.recordSpend(0.25);
    const pending = ledger.recordSpend(0.25);
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 1 });
    await pending;
  });

  it('refuses an amount that is not a finite, non-negative number, leaving the total alone', async () => {
    const ledger = await freshLedger();
    for (const bad of [Number.NaN, -0.5, Number.POSITIVE_INFINITY]) {
      expect(await ledger.recordSpend(bad)).toMatchObject({ ok: false, kind: 'invalid_input' });
    }
    expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 0 });
  });

  it('keeps the new total in memory even when saving it fails', async () => {
    const diskFull = { ok: false, error: 'Something went wrong. Please try again.', kind: 'unknown' } as const;
    vi.doMock('./atomicFile.js', async (importOriginal) => ({ ...(await importOriginal<object>()), writeFileAtomic: async () => diskFull }));
    try {
      const ledger = await freshLedger();
      expect(await ledger.recordSpend(0.3)).toEqual(diskFull);
      expect(await ledger.spentSoFar()).toEqual({ ok: true, data: 0.3 });
    } finally {
      vi.doUnmock('./atomicFile.js');
    }
  });
});
