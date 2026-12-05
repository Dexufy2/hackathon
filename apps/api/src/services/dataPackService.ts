import { readFile } from 'node:fs/promises';
import { DataPackSchema, fail, ok, type DataPack, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';

// The committed DOSM data pack: household income percentiles, household counts and internet access per state.

/** Reads the data pack from disk and checks it against DataPackSchema. */
export async function loadDataPack(): Promise<Result<DataPack>> {
  try {
    const parsed = DataPackSchema.safeParse(JSON.parse(await readFile(config.dataPackPath, 'utf8')));
    if (!parsed.success) return fail('The data pack is damaged. Rebuild it with npm run datapack.', 'invalid_data');
    return ok(parsed.data);
  } catch (cause) {
    return failFromError(cause);
  }
}
