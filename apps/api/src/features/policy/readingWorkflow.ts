import {
  chunkClauses, fail, ok, splitChunkInHalf, splitClauses,
  type AiCall, type Clause, type PolicyModel, type Project, type ReadingChunk, type Result,
} from '@civic/core';
import { readClauses, type ReadingContext } from '../../services/ai/policyReader.js';
import { filterRelevantClauses } from '../../services/ai/sectionFilter.js';
import { runLimits } from '../../services/appSettings.js';
import { ingestPolicyDocument, validatePolicyUpload } from '../../services/documentService.js';
import { durable } from '../../services/durableJobs.js';
import { type JobListener } from '../../services/jobService.js';
import { appendAiCalls, loadProject, updateProject } from '../../services/projectStore.js';
import { queueWork, runningJob } from '../../services/workQueue.js';
import { assembleModel, cleanChunk, findMissing, isUnread, withoutClauses } from '../../utils/readingCleaner.js';

// The reading job: validate and ingest an uploaded policy (.pdf, .docx, .txt, .md) into version 1 in the background.
// Every project write goes through updateProject, so the job applies its result to the project as it is then.

export interface Upload { name: string; bytes: Uint8Array }
type SpendLog = (call: AiCall) => void;
type ChunkReader = (chunk: Clause[]) => Promise<Result<ReadingChunk>>;
type Failure = Extract<Result<unknown>, { ok: false }>;
interface ReadInput { projectId: string; pdfName: string; pages: string[]; priorCalls?: AiCall[] }
interface LocalUploadInput { projectId: string; pdfName: string; bytes: Uint8Array }

export const ALREADY_CONFIRMED = 'This policy is already confirmed. Make changes on the Fix screen.';
const STILL_READING = 'This policy is still being read. Wait for it to finish.';
const DEFINITION_WORDS = /definition|interpretation|takrif|tafsiran/i;
const SKIPPED_BOILERPLATE_SUMMARY = 'Skipped non-rule background or administrative section.';

/** Builds what every chunk is read with: the first non-empty line as the title, and any definitions clauses. */
function buildContext(pages: string[], clauses: Clause[]): ReadingContext {
  const title = pages
    .flatMap((page) => page.split(/\r?\n/))
    .map((line) => line.replace(/^#{1,6}\s+/, '').trim())
    .find((line) => line !== '') ?? '';
  const definitions = clauses.filter((c) => DEFINITION_WORDS.test(`${c.heading ?? ''}\n${c.text.split(/\r?\n/)[0] ?? ''}`));
  return { title, definitions };
}

/** Merges two ReadingChunks obtained from auto-split halves into a single ReadingChunk. */
function combineReadings(left: ReadingChunk, right: ReadingChunk): ReadingChunk {
  return {
    readings: [...left.readings, ...right.readings],
    rules: [...left.rules, ...right.rules],
    questions: [...left.questions, ...right.questions],
  };
}

/** Makes the chunk reader for one run: logs every AI call, reports progress, and auto-splits on max_tokens. */
function chunkReader(context: ReadingContext, emit: JobListener, log: SpendLog): ChunkReader {
  const readOne = async (chunk: Clause[]): Promise<Result<ReadingChunk>> => {
    const read = await readClauses(chunk, context, log);
    if (!read.ok) {
      if (read.kind === 'max_tokens') {
        const halves = splitChunkInHalf(chunk);
        if (halves) {
          const [left, right] = halves;
          emit({
            type: 'progress',
            message: `Chunk of ${chunk.length} clauses hit the output limit; splitting into ${left.length} and ${right.length} clauses.`,
          });
          const leftResult = await readOne(left);
          if (!leftResult.ok) return leftResult;
          const rightResult = await readOne(right);
          if (!rightResult.ok) return rightResult;
          return ok(combineReadings(leftResult.data, rightResult.data));
        }
        if (chunk.length === 1) {
          const clause = chunk[0]!;
          console.warn(`[civic-zero] Clause ${clause.id} hit AI output limit; marked for manual review.`);
          emit({
            type: 'progress',
            message: `Clause ${clause.id} hit the output limit; marked for manual review.`,
          });
          return ok({
            readings: [{
              clauseId: clause.id,
              status: 'unclear',
              plainSummary: 'This clause was too long to read in one pass. Check it yourself.',
              quotes: [],
              ruleIds: [],
            }],
            rules: [],
            questions: [{
              id: '',
              clauseId: clause.id,
              text: `Clause ${clause.id} was too long for the AI to read in one pass. What does it require?`,
            }],
          });
        }
      }
      return read;
    }
    log(read.data.call);
    emit({ type: 'progress', message: `Read ${chunk.length} ${chunk.length === 1 ? 'clause' : 'clauses'}.` });
    const cleaned = cleanChunk(chunk, read.data.data);
    return ok({ ...cleaned, rules: cleaned.rules.map((rule) => ({ ...rule, source: 'document' as const })) });
  };
  return readOne;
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

/** Builds deterministic no_rule readings for boilerplate clauses skipped by the section relevance pre-filter. */
function skippedBoilerplateChunk(skipped: Clause[]): ReadingChunk {
  return {
    readings: skipped.map((clause) => ({
      clauseId: clause.id,
      status: 'no_rule' as const,
      plainSummary: SKIPPED_BOILERPLATE_SUMMARY,
      quotes: [],
      ruleIds: [],
    })),
    rules: [],
    questions: [],
  };
}

/** Reads pages into a policy model: split, filter boilerplate, read in token-budgeted chunks, re-ask once for missing clauses. */
export async function runReading(pages: string[], emit: JobListener, log: SpendLog): Promise<Result<PolicyModel>> {
  const clauses = splitClauses(pages);
  const context = buildContext(pages, clauses);
  const filtered = await filterRelevantClauses(clauses, context.title, log);
  if (filtered.usedAi && filtered.call) log(filtered.call);

  const { kept, skipped } = filtered;
  const skippedParts: ReadingChunk[] = skipped.length > 0 ? [skippedBoilerplateChunk(skipped)] : [];

  if (skipped.length > 0) {
    emit({
      type: 'progress',
      message: `Skipped ${skipped.length} non-rule boilerplate ${skipped.length === 1 ? 'clause' : 'clauses'}. Reading ${kept.length} policy ${kept.length === 1 ? 'clause' : 'clauses'}.`,
    });
  }
  emit({ type: 'progress', message: `Found ${kept.length} ${kept.length === 1 ? 'clause' : 'clauses'}. Reading them now.` });

  const read = chunkReader(context, emit, log);
  const first = await readPooled(chunkClauses(kept), read);
  if (!first.ok) return first;

  const firstParts = [...skippedParts, ...first.data];
  const missing = findMissing(clauses, firstParts);
  if (missing.length === 0) return ok(assembleModel(clauses, firstParts));
  emit({ type: 'progress', message: `Reading ${missing.length} skipped ${missing.length === 1 ? 'clause' : 'clauses'} again.` });
  const second = await readPooled(chunkClauses(missing), read);
  if (!second.ok) return second;
  // The re-ask replaces everything the first pass said about those clauses, so nothing is doubled.
  const reasked = new Set(missing.map((clause) => clause.id));
  return ok(assembleModel(clauses, [...firstParts.map((part) => withoutClauses(part, reasked)), ...second.data]));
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
  const calls: AiCall[] = [...(input.priorCalls ?? [])];
  const read = await runReading(input.pages, emit, (call) => { calls.push(call); });
  const logged = await appendAiCalls(input.projectId, calls);
  if (!read.ok) return emitFailure(emit, read);
  if (!logged.ok) return emitFailure(emit, logged);
  const saved = await updateProject(input.projectId, (project) => setFirstVersion(project, read.data, input.pdfName));
  if (!saved.ok) return emitFailure(emit, saved);
  emit({ type: 'done', data: summarise(read.data) });
}

/** Ingests an uploaded policy document (including Haiku vision fallback if needed) and reads it into version 1. */
async function ingestAndRead(input: LocalUploadInput, emit: JobListener): Promise<void> {
  const ingestionCalls: AiCall[] = [];
  const ingested = await ingestPolicyDocument(
    { name: input.pdfName, bytes: input.bytes },
    { emit, onSpend: (call) => { ingestionCalls.push(call); } },
  );
  if (!ingested.ok) {
    if (ingestionCalls.length > 0) await appendAiCalls(input.projectId, ingestionCalls);
    return emitFailure(emit, ingested);
  }
  await readIntoVersion(
    { projectId: input.projectId, pdfName: input.pdfName, pages: ingested.data.pages, priorCalls: ingestionCalls },
    emit,
  );
}

/** Loads a project whose policy can still be replaced, because no version of it is confirmed. */
async function loadReplaceable(projectId: string): Promise<Result<Project>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  return loaded.data.versions.some((version) => version.confirmedAt) ? fail(ALREADY_CONFIRMED, 'conflict') : loaded;
}

/** Validates the project and uploaded policy file synchronously, then starts a background reading job. */
export async function startReading(projectId: string, upload: Upload): Promise<Result<string>> {
  const loaded = await loadReplaceable(projectId);
  if (!loaded.ok) return loaded;
  const validated = validatePolicyUpload(upload.name, upload.bytes);
  if (!validated.ok) return validated;
  if (durable) {
    const input = { projectId, pdfName: upload.name, pdf: Buffer.from(upload.bytes).toString('base64') };
    return queueWork('pdf', projectId, input, readUploadedPdf);
  }
  // Checked after the last await, so two uploads at once can never both start a job.
  if (await runningJob(projectId, 'reading')) return fail(STILL_READING, 'conflict');
  const input: LocalUploadInput = { projectId, pdfName: upload.name, bytes: upload.bytes };
  return queueWork('reading', projectId, input, ingestAndRead);
}

/** Worker entry point for durable AWS 'pdf' jobs; handles .pdf, .docx, .txt, and .md uploads seamlessly. */
export async function readUploadedPdf(input: { projectId: string; pdfName: string; pdf: string }, emit: JobListener) {
  await ingestAndRead(
    { projectId: input.projectId, pdfName: input.pdfName, bytes: Buffer.from(input.pdf, 'base64') },
    emit,
  );
}
