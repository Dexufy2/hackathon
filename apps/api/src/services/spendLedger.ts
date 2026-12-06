import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { fail, ok, type Result } from '@civic/core';
import { ownerDirectory } from './identity.js';
import { config } from '../config/env.js';
import { errorCodeOf, writeFileAtomic } from './atomicFile.js';

// The app-wide running total of estimated Bedrock spend, kept in `${dataDir}/spend.json` so it survives a restart.
// bedrockService checks it before every send and adds every billed attempt to it.

const SpendFileSchema = z.object({ spentUsd: z.number().finite().nonnegative() });
const BAD_AMOUNT = 'A spend amount must be a number of US dollars, zero or more.';
// The total as last read or recorded. spend.json is read once, on first use.
const totals = new Map<string, Promise<number>>();
// The last queued record; each new record waits for it, so two records at once never lose an update.
let lastRecord: Promise<unknown> = Promise.resolve();

/** Returns the path of the file that keeps the running total. */
function spendFile(): string {
  return join(ownerDirectory(), 'spend.json');
}

/** Logs that spend.json can't be trusted and counts the whole limit as spent, so the app fails closed. */
function failClosed(detail: unknown): number {
  console.error(`[civic-zero] ${spendFile()} is damaged or unreadable, so the AI budget counts as used up. Fix the file, or delete it to count from zero.`, detail);
  return config.spendLimitUsd;
}

/** Reads the saved total: a missing file means nothing spent; a damaged or unreadable one counts as the whole limit. */
async function readTotal(): Promise<number> {
  try {
    const saved = SpendFileSchema.safeParse(JSON.parse(await readFile(spendFile(), 'utf8')));
    return saved.success ? saved.data.spentUsd : failClosed(saved.error);
  } catch (cause) {
    return errorCodeOf(cause) === 'ENOENT' ? 0 : failClosed(cause);
  }
}

/** Gives the running total, reading spend.json on first use only; first calls at the same time share that one read. */
function loadTotal(): Promise<number> {
  const file = spendFile();
  const total = totals.get(file) ?? readTotal();
  totals.set(file, total);
  return total;
}

/** Gives the estimated US dollars the whole app has spent on Bedrock so far, after every record already queued. */
export async function spentSoFar(): Promise<Result<number>> {
  await lastRecord; // never rejects: addAndSave returns a Result instead of throwing
  return ok(await loadTotal());
}

/** Adds an amount to the total, keeping it in memory even when saving it to spend.json fails. */
async function addAndSave(usd: number): Promise<Result<number>> {
  if (!Number.isFinite(usd) || usd < 0) return fail(BAD_AMOUNT, 'invalid_input');
  const after = (await loadTotal()) + usd;
  totals.set(spendFile(), Promise.resolve(after));
  const saved = await writeFileAtomic(spendFile(), `${JSON.stringify({ spentUsd: after }, null, 2)}\n`);
  return saved.ok ? ok(after) : saved;
}

/** Adds one billed call's estimated cost to the running total and saves it; records run one at a time. */
export function recordSpend(usd: number): Promise<Result<number>> {
  const recorded = lastRecord.then(() => addAndSave(usd));
  lastRecord = recorded;
  return recorded;
}
