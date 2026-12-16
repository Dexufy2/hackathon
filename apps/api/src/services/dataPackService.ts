import { readFile } from 'node:fs/promises';
import { DataPackSchema, fail, ok, type DataPack, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';

// The committed DOSM data pack: household income percentiles, household counts and internet access per state.

/** What officers see when the data pack can't be used; the log says how to rebuild it. */
export const DATA_UNAVAILABLE = "The population data isn't available right now. Please contact your Civic Zero administrator.";

/** Reads the data pack from disk and checks it against DataPackSchema. */
export async function loadDataPack(): Promise<Result<DataPack>> {
  try {
    const parsed = DataPackSchema.safeParse(JSON.parse(await readFile(config.dataPackPath, 'utf8')));
    if (!parsed.success) {
      console.error('[civic-zero] The data pack is damaged. Rebuild it with npm run datapack.');
      return fail(DATA_UNAVAILABLE, 'invalid_data');
    }
    return ok(parsed.data);
  } catch (cause) {
    return failFromError(cause);
  }
}
