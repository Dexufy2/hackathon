import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { errorCodeOf, writeFileAtomic } from './atomicFile.js';

let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'civic-atomic-'));
});
afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('writeFileAtomic', () => {
  it('makes the folder, replaces earlier content and leaves no temp file behind', async () => {
    const path = join(dir, 'nested', 'p-1.json');
    expect(await writeFileAtomic(path, 'first')).toEqual({ ok: true, data: true });
    expect(await writeFileAtomic(path, 'second')).toEqual({ ok: true, data: true });
    expect(await readFile(path, 'utf8')).toBe('second');
    expect(await readdir(join(dir, 'nested'))).toEqual(['p-1.json']);
  });

  it('returns a failed result instead of throwing when the folder cannot be made', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const blocker = join(dir, 'a-file');
    await writeFile(blocker, 'not a folder', 'utf8');
    expect(await writeFileAtomic(join(blocker, 'p-2.json'), 'text')).toMatchObject({ ok: false, kind: 'unknown' });
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });
});

describe('errorCodeOf', () => {
  it('reads the code of a failed file call, or an empty string when there is none', () => {
    expect([Object.assign(new Error('gone'), { code: 'ENOENT' }), new Error('plain'), null].map(errorCodeOf)).toEqual(['ENOENT', '', '']);
  });
});
