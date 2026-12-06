import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { fail, ok, type Result } from '@civic/core';
import { readObject, writeObject } from './awsStorage.js';
import { ownerDirectory } from './identity.js';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';
import { errorCodeOf, writeFileAtomic } from './atomicFile.js';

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

/** Returns the folder that holds every project's uploaded rows. */
function uploadsDir(): string {
  return join(ownerDirectory(), 'uploads');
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
  if (config.storage === 'aws') {
    try {
      await writeObject(`uploads/${projectId}.json`, upload);
      return ok(true);
    } catch (cause) { return failFromError(cause); }
  }
  return writeFileAtomic(join(uploadsDir(), `${projectId}.json`), JSON.stringify(upload));
}

/** Reads a project's uploaded rows; no upload yet, or an id that could leave the data folder, reads as no upload. */
export async function loadRows(projectId: string): Promise<Result<StoredRows>> {
  if (!SAFE_ID.test(projectId)) return fail(NO_UPLOAD, 'no_upload');
  try {
    if (config.storage === 'aws') return parseRows(await readObject(`uploads/${projectId}.json`));
    return parseRows(await readFile(join(uploadsDir(), `${projectId}.json`), 'utf8'));
  } catch (cause) {
    if (errorCodeOf(cause) === 'ENOENT' || (cause instanceof Error && cause.name === 'NoSuchKey')) return fail(NO_UPLOAD, 'no_upload');
    return failFromError(cause);
  }
}
