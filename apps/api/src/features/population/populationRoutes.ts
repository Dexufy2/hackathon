import { Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { z } from 'zod';
import { StateCodeSchema, fail, ok, type Result, type StateCode } from '@civic/core';
import { checkPrivateColumns, mapPrivateColumns, uploadPopulationCsv, type MappingSummary } from './privateWorkflow.js';
import { choosePublicStates } from './publicWorkflow.js';

// Population routes: pick public DOSM states, or upload a private CSV and say which column holds which fact. A
// mapping can be checked first (POST .../private/check, which saves nothing) and saved once chosen (PUT .../private).

const PICK_STATE = 'Pick at least one state or territory.';
const NO_FILE = 'Please choose a CSV file to upload.';
const PICK_COLUMNS = 'Choose what each column holds.';
const MappingSchema = z.record(z.string(), z.string());

// Kinds a workflow can fail with. A missing confirmed reading or a missing upload is a step to do first: 409.
const STATUS_BY_KIND: Record<string, ContentfulStatusCode> = {
  invalid_input: 400, not_csv: 400, too_large: 400, too_many_rows: 400, no_rows: 400, broken_quote: 400,
  not_found: 404, conflict: 409, no_upload: 409, damaged: 500, invalid_data: 500,
};

export const populationRoutes = new Hono();

/** Maps a failed result's kind to its HTTP status; anything unexpected is a server error. */
function statusFor(kind?: string): ContentfulStatusCode {
  return STATUS_BY_KIND[kind ?? ''] ?? 500;
}

/** Reads the picked states from a request body: at least one, each a known code, each kept once. */
function readStates(body: unknown): Result<StateCode[]> {
  const states = (body as { states?: unknown } | null)?.states;
  if (!Array.isArray(states) || states.length === 0) return fail(PICK_STATE, 'invalid_input');
  const codes: StateCode[] = [];
  for (const state of states) {
    const code = StateCodeSchema.safeParse(state);
    if (!code.success) return fail(`Unknown place: ${String(state)}`, 'invalid_input');
    codes.push(code.data);
  }
  return ok([...new Set(codes)]);
}

/** Reads the column mapping from a request body: column names to the facts they hold. */
function readMapping(body: unknown): Result<Record<string, string>> {
  const parsed = MappingSchema.safeParse((body as { mapping?: unknown } | null)?.mapping);
  return parsed.success ? ok(parsed.data) : fail(PICK_COLUMNS, 'invalid_input');
}

type MappingWorkflow = (projectId: string, mapping: Record<string, string>) => Promise<Result<MappingSummary>>;

/** Reads the mapping from a request body and runs a mapping workflow on it: the check alone, or the check that saves. */
async function runMapping(projectId: string, body: unknown, workflow: MappingWorkflow): Promise<Result<MappingSummary>> {
  const mapping = readMapping(body);
  return mapping.ok ? workflow(projectId, mapping.data) : mapping;
}

populationRoutes.put('/:id/population/public', async (c) => {
  const states = readStates(await c.req.json().catch(() => null));
  if (!states.ok) return c.json({ error: states.error }, 400);
  const chosen = await choosePublicStates(c.req.param('id'), states.data);
  return chosen.ok ? c.json(chosen.data) : c.json({ error: chosen.error }, statusFor(chosen.kind));
});

populationRoutes.post('/:id/population/csv', async (c) => {
  const body = await c.req.parseBody().catch((): Record<string, unknown> => ({}));
  const file = body['file'];
  if (!(file instanceof File)) return c.json({ error: NO_FILE }, 400);
  const uploaded = await uploadPopulationCsv(c.req.param('id'), { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
  return uploaded.ok ? c.json(uploaded.data) : c.json({ error: uploaded.error }, statusFor(uploaded.kind));
});

populationRoutes.post('/:id/population/private/check', async (c) => {
  const checked = await runMapping(c.req.param('id'), await c.req.json().catch(() => null), checkPrivateColumns);
  return checked.ok ? c.json(checked.data) : c.json({ error: checked.error }, statusFor(checked.kind));
});

populationRoutes.put('/:id/population/private', async (c) => {
  const mapped = await runMapping(c.req.param('id'), await c.req.json().catch(() => null), mapPrivateColumns);
  return mapped.ok ? c.json(mapped.data) : c.json({ error: mapped.error }, statusFor(mapped.kind));
});
