import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';
import { fail, ok, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';

// A project's uploaded CSV rows: one JSON file per project in `${dataDir}/uploads`, written through a temp file
// and a rename. Raw rows stay here, never in the project file, and are never sent to the AI.

const StoredRowsSchema = z.object({
  fileName: z.string(),
  headers: z.array(z.string()),
  rows: z.array(z.array(z.string())),
});
export type StoredRows = z.infer<typeof StoredRowsSchema>;

const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const NOT_FOUND = 'This project no longer exists.';
const NO_UPLOAD = 'Upload a CSV file first.';
const DAMAGED = 'This uploaded file is damaged. Please upload it again.';
const BUSY_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);

/** Returns the folder that holds every project's uploaded rows. */
function uploadsDir(): string {
  return join(config.dataDir, 'uploads');
}

/** Reads the error code of a failed file call, such as 'ENOENT'. */
function errorCodeOf(cause: unknown): string {
  return (cause as { code?: string } | null)?.code ?? '';
}

/** Moves the temp file over the rows file, retrying briefly while Windows holds the target open. */
async function replaceFile(from: string, to: string, retriesLeft = 4): Promise<void> {
  try {
    await rename(from, to);
  } catch (cause) {
    if (retriesLeft === 0 || !BUSY_CODES.has(errorCodeOf(cause))) throw cause;
    await sleep(50);
    await replaceFile(from, to, retriesLeft - 1);
  }
}

/** Parses a rows file's text; text that is not JSON or not rows-shaped reads as damaged. */
function parseRows(text: string): Result<StoredRows> {
  try {
    const parsed = StoredRowsSchema.safeParse(JSON.parse(text));
    return parsed.success ? ok(parsed.data) : fail(DAMAGED, 'damaged');
  } catch {
    return fail(DAMAGED, 'damaged');
  }
}

/** Saves a project's uploaded rows, replacing any earlier upload; never throws. */
export async function saveRows(projectId: string, upload: StoredRows): Promise<Result<true>> {
  if (!SAFE_ID.test(projectId)) return fail(NOT_FOUND, 'not_found');
  const temp = join(uploadsDir(), `.${projectId}.${randomUUID()}.tmp`);
  try {
    await mkdir(uploadsDir(), { recursive: true });
    await writeFile(temp, JSON.stringify(upload), 'utf8');
    await replaceFile(temp, join(uploadsDir(), `${projectId}.json`));
    return ok(true);
  } catch (cause) {
    await rm(temp, { force: true }).catch(() => undefined);
    return failFromError(cause);
  }
}

/** Reads a project's uploaded rows; no upload yet, or an id that could leave the data folder, reads as no upload. */
export async function loadRows(projectId: string): Promise<Result<StoredRows>> {
  if (!SAFE_ID.test(projectId)) return fail(NO_UPLOAD, 'no_upload');
  try {
    return parseRows(await readFile(join(uploadsDir(), `${projectId}.json`), 'utf8'));
  } catch (cause) {
    if (errorCodeOf(cause) === 'ENOENT') return fail(NO_UPLOAD, 'no_upload');
    return failFromError(cause);
  }
}
