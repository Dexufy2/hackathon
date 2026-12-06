import { durable } from '../../services/durableJobs.js';
import { queueWork, runningJob } from '../../services/workQueue.js';
import { fail, ok, splitClauses, type AiCall, type Clause, type PolicyModel, type Project, type ReadingChunk, type Result } from '@civic/core';
import { readClauses, type ReadingContext } from '../../services/ai/policyReader.js';
import { runLimits } from '../../services/appSettings.js';
import { type JobListener } from '../../services/jobService.js';
import { extractPdfText } from '../../services/pdfService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { assembleModel, cleanChunk, findMissing, isUnread, withoutClauses } from '../../utils/readingCleaner.js';

// The reading job: read an uploaded PDF into version 1 in the background. Every project write goes through
// updateProject, so the job applies its result to the project as it is then, never to a copy from its start.

export interface Upload { name: string; bytes: Uint8Array }
type SpendLog = (call: AiCall) => void;
type ChunkReader = (chunk: Clause[]) => Promise<Result<ReadingChunk>>;
type Failure = Extract<Result<unknown>, { ok: false }>;
interface ReadInput { projectId: string; pdfName: string; pages: string[] }

export const ALREADY_CONFIRMED = 'This policy is already confirmed. Make changes on the Fix screen.';
const STILL_READING = 'This policy is still being read. Wait for it to finish.';
const CHUNK_SIZE = 12;
const DEFINITION_WORDS = /definition|interpretation|takrif|tafsiran/i;

/** Cuts clauses into chunks of at most 12, in document order. */
function chunksOf(clauses: Clause[]): Clause[][] {
  const chunks: Clause[][] = [];
  for (let i = 0; i < clauses.length; i += CHUNK_SIZE) chunks.push(clauses.slice(i, i + CHUNK_SIZE));
  return chunks;
}

/** Builds what every chunk is read with: the first line of page 1 as the title, and any definitions clauses. */
function buildContext(pages: string[], clauses: Clause[]): ReadingContext {
  const title = pages[0]?.split(/\r?\n/).map((line) => line.trim()).find((line) => line !== '') ?? '';
  const definitions = clauses.filter((c) => DEFINITION_WORDS.test(`${c.heading ?? ''}\n${c.text.split(/\r?\n/)[0] ?? ''}`));
  return { title, definitions };
}

/** Makes the chunk reader for one run: every AI call goes to the spend log, and progress is reported. */
function chunkReader(context: ReadingContext, emit: JobListener, log: SpendLog): ChunkReader {
  return async (chunk) => {
    const read = await readClauses(chunk, context, log);
    if (!read.ok) return read;
    log(read.data.call);
    emit({ type: 'progress', message: `Read ${chunk.length} ${chunk.length === 1 ? 'clause' : 'clauses'}.` });
    const cleaned = cleanChunk(chunk, read.data.data);
    return ok({ ...cleaned, rules: cleaned.rules.map((rule) => ({ ...rule, source: 'document' as const })) });
  };
}

/** Reads chunks with at most aiConcurrency in flight, in order; starts no new chunk after a failure. */
async function readPooled(chunks: Clause[][], read: ChunkReader): Promise<Result<ReadingChunk[]>> {
  const parts: ReadingChunk[] = [];
  let failure: Failure | undefined;
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < chunks.length && !failure) {
      const index = next++;
      const result = await read(chunks[index] ?? []);
      if (result.ok) parts[index] = result.data;
      else failure ??= result;
    }
  };
  await Promise.all(Array.from({ length: runLimits.aiConcurrency }, worker));
  return failure ?? ok(parts);
}

/** Reads pages into a policy model: split, read in chunks, re-ask once for skipped clauses; every AI call goes to log. */
export async function runReading(pages: string[], emit: JobListener, log: SpendLog): Promise<Result<PolicyModel>> {
  const clauses = splitClauses(pages);
  const read = chunkReader(buildContext(pages, clauses), emit, log);
  emit({ type: 'progress', message: `Found ${clauses.length} clauses. Reading them now.` });
  const first = await readPooled(chunksOf(clauses), read);
  if (!first.ok) return first;
  const missing = findMissing(clauses, first.data);
  if (missing.length === 0) return ok(assembleModel(clauses, first.data));
  emit({ type: 'progress', message: `Reading ${missing.length} skipped ${missing.length === 1 ? 'clause' : 'clauses'} again.` });
  const second = await readPooled(chunksOf(missing), read);
  if (!second.ok) return second;
  // The re-ask replaces everything the first pass said about those clauses, so nothing is doubled.
  const reasked = new Set(missing.map((clause) => clause.id));
  return ok(assembleModel(clauses, [...first.data.map((part) => withoutClauses(part, reasked)), ...second.data]));
}

/** Counts what a reading found, for the job's done event. */
function summarise(model: PolicyModel): { clauses: number; read: number; questions: number } {
  const read = model.readings.filter((reading) => !isUnread(reading)).length;
  return { clauses: model.clauses.length, read, questions: model.questions.length };
}

/** Ends a job with a failed result's plain message and kind. */
function emitFailure(emit: JobListener, failure: Failure): void {
  emit({ type: 'failed', message: failure.error, kind: failure.kind ?? 'unknown' });
}

/** Makes the reading version 1 of the project as it is now, unless a version was confirmed while it was read. */
function setFirstVersion(project: Project, model: PolicyModel, pdfName: string): Result<Project> {
  if (project.versions.some((version) => version.confirmedAt)) return fail(ALREADY_CONFIRMED, 'conflict');
  return ok({ ...project, pdfName, versions: [{ number: 1, model, editedClauseIds: [] }] });
}

/** The reading job: saves its AI calls first, then version 1; a failed reading changes nothing but the AI log. */
export async function readIntoVersion(input: ReadInput, emit: JobListener): Promise<void> {
  const calls: AiCall[] = [];
  const read = await runReading(input.pages, emit, (call) => { calls.push(call); });
  const logged = await appendAiCalls(input.projectId, calls);
  if (!read.ok) return emitFailure(emit, read);
  if (!logged.ok) return emitFailure(emit, logged);
  const saved = await updateProject(input.projectId, (project) => setFirstVersion(project, read.data, input.pdfName));
  if (!saved.ok) return emitFailure(emit, saved);
  emit({ type: 'done', data: summarise(read.data) });
}

/** Loads a project whose policy can still be replaced, because no version of it is confirmed. */
async function loadReplaceable(projectId: string): Promise<Result<Project>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  return loaded.data.versions.some((version) => version.confirmedAt) ? fail(ALREADY_CONFIRMED, 'conflict') : loaded;
}

/** Checks the project and the PDF, then starts a background job that reads it into version 1; returns the job id. */
export async function startReading(projectId: string, upload: Upload): Promise<Result<string>> {
  const loaded = await loadReplaceable(projectId);
  if (!loaded.ok) return loaded;
  if (durable) {
    const input = { projectId, pdfName: upload.name, pdf: Buffer.from(upload.bytes).toString('base64') };
    return queueWork('pdf', projectId, input, readUploadedPdf);
  }
  const text = await extractPdfText(upload.bytes);
  if (!text.ok) return text;
  // Checked after the last await, so two uploads at once can never both start a job.
  if (await runningJob(projectId, 'reading')) return fail(STILL_READING, 'conflict');
  const input = { projectId, pdfName: upload.name, pages: text.data.pages };
  return queueWork('reading', projectId, input, readIntoVersion);
}

export async function readUploadedPdf(input: { projectId: string; pdfName: string; pdf: string }, emit: JobListener) {
  const text = await extractPdfText(Buffer.from(input.pdf, 'base64'));
  if (!text.ok) return emitFailure(emit, text);
  await readIntoVersion({ projectId: input.projectId, pdfName: input.pdfName, pages: text.data.pages }, emit);
}
