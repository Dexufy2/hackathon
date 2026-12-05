import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { ok, type Result } from '@civic/core';
import { failFromError } from '../utils/errorParser.js';

// File helpers the stores share: write a file through a temp file and a rename, so a crash never leaves
// half a file, and read the code of a failed file call.

const BUSY_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);

/** Reads the error code of a failed file call, such as 'ENOENT'. */
export function errorCodeOf(cause: unknown): string {
  return (cause as { code?: string } | null)?.code ?? '';
}

/** Moves the temp file over the target, retrying briefly while Windows holds the target open. */
async function replaceFile(from: string, to: string, retriesLeft = 4): Promise<void> {
  try {
    await rename(from, to);
  } catch (cause) {
    if (retriesLeft === 0 || !BUSY_CODES.has(errorCodeOf(cause))) throw cause;
    await sleep(50);
    await replaceFile(from, to, retriesLeft - 1);
  }
}

/** Writes text to a file through a temp file in the same folder and a rename, making the folder if needed; never throws. */
export async function writeFileAtomic(path: string, text: string): Promise<Result<true>> {
  const folder = dirname(path);
  const temp = join(folder, `.${basename(path)}.${randomUUID()}.tmp`);
  try {
    await mkdir(folder, { recursive: true });
    await writeFile(temp, text, 'utf8');
    await replaceFile(temp, path);
    return ok(true);
  } catch (cause) {
    await rm(temp, { force: true }).catch(() => undefined);
    return failFromError(cause);
  }
}
