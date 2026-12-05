import {
  checkReading, fail, ok, splitClauses, verifyQuote,
  type AiCall, type Clause, type ClauseId, type ClauseReading, type PolicyModel, type PolicyRule,
  type PolicyVersion, type Project, type Question, type ReadingCheck, type ReadingChunk, type Result,
} from '@civic/core';
import { applyAnswers, readClauses, type AnswerUpdate, type ReadingContext } from '../../services/ai/policyReader.js';
import { runLimits } from '../../services/appSettings.js';
import { startJob, type JobListener } from '../../services/jobService.js';
import { extractPdfText } from '../../services/pdfService.js';
import { loadProject, saveProject } from '../../services/projectStore.js';

// The policy reading workflow: read an uploaded PDF into version 1, save the officer's answers, then confirm.
// AI output is never trusted: code drops anything outside the chunk, checks every quote and numbers the questions.

export type Answer = NonNullable<Question['answer']>;
export interface Upload { name: string; bytes: Uint8Array }
type ChunkReader = (chunk: Clause[]) => Promise<Result<ReadingChunk>>;
type Failure = Extract<Result<unknown>, { ok: false }>;
interface OpenVersion { project: Project; version: PolicyVersion }

const CHUNK_SIZE = 12;
const UNREAD_SUMMARY = "Couldn't read this clause. Check it yourself.";
const DEFINITION_WORDS = /definition|interpretation|takrif|tafsiran/i;
const ALREADY_CONFIRMED = 'This policy is already confirmed. Make changes on the Fix screen.';
const NO_POLICY = 'Upload a policy PDF first.';
const QUESTION_GONE = 'This question no longer exists.';
const ANSWER_ALL = 'Answer every question first.';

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

/** Keeps the items that belong to one of the chunk's clauses. */
function inChunk<T extends { clauseId: ClauseId }>(chunk: Clause[], items: T[]): T[] {
  const ids = new Set(chunk.map((clause) => clause.id));
  return items.filter((item) => ids.has(item.clauseId));
}

/** Keeps the first reading the AI gave for each clause. */
function firstPerClause(readings: ClauseReading[]): ClauseReading[] {
  const byClause = new Map<ClauseId, ClauseReading>();
  for (const reading of readings) if (!byClause.has(reading.clauseId)) byClause.set(reading.clauseId, reading);
  return [...byClause.values()];
}

/** Tells whether a rule can be kept: its quote is word for word in its clause, and an eligibility rule has a condition. */
function isSoundRule(rule: PolicyRule, clauseText: string): boolean {
  // A category with no conditions would cover everyone, so the AI's reading would decide outcomes.
  if (rule.kind === 'eligibility' && rule.conditions.length === 0) return false;
  return rule.quote.trim() !== '' && verifyQuote(rule.quote, clauseText);
}

/** Splits rules into the sound ones and the clauses of those that are not. */
function checkRules(chunk: Clause[], rules: PolicyRule[]): { kept: PolicyRule[]; unsound: ClauseId[] } {
  const texts = new Map(chunk.map((clause) => [clause.id, clause.text]));
  const kept = rules.filter((rule) => isSoundRule(rule, texts.get(rule.clauseId) ?? ''));
  return { kept, unsound: rules.filter((rule) => !kept.includes(rule)).map((rule) => rule.clauseId) };
}

/** Drops a reading's misquotes and marks it unclear when any quote or rule of its clause failed a check. */
function doubtReading(reading: ClauseReading, badQuotes: ReadingCheck['badQuotes'], doubtful: Set<ClauseId>): ClauseReading {
  if (!doubtful.has(reading.clauseId)) return reading;
  const bad = new Set(badQuotes.filter((b) => b.clauseId === reading.clauseId).map((b) => b.quote));
  return { ...reading, status: 'unclear', quotes: reading.quotes.filter((quote) => !bad.has(quote)) };
}

/** The question for a clause the AI skipped, or marked unclear without asking. */
function unreadQuestion(clauseId: ClauseId): string {
  return `We couldn't read clause ${clauseId}. What does it require?`;
}

/** The question for a clause whose rule or quote did not match its words. */
function unmatchedQuestion(clauseId: ClauseId): string {
  return `We couldn't match our reading of clause ${clauseId} to its words. What does it require?`;
}

/** Builds a question for each unclear reading whose clause has none, so Confirm stays locked until the officer answers. */
function askAboutUnclear(readings: ClauseReading[], questions: Question[], textFor: (id: ClauseId) => string): Question[] {
  const asked = new Set(questions.map((question) => question.clauseId));
  return readings
    .filter((reading) => reading.status === 'unclear' && !asked.has(reading.clauseId))
    .map((reading) => ({ id: '', clauseId: reading.clauseId, text: textFor(reading.clauseId) }));
}

/** Keeps only what the AI said about these clauses: one reading each, exact quotes, sound rules, no answers; asks about doubts. */
function cleanChunk(chunk: Clause[], raw: ReadingChunk): ReadingChunk {
  const check = checkReading(chunk, raw.readings);
  const rules = checkRules(chunk, inChunk(chunk, raw.rules));
  const doubtful = new Set([...rules.unsound, ...check.badQuotes.map((bad) => bad.clauseId)]);
  const readings = firstPerClause(inChunk(chunk, raw.readings)).map((reading) => doubtReading(reading, check.badQuotes, doubtful));
  const questions = inChunk(chunk, raw.questions).map(({ answer: _answer, ...question }) => question);
  const doubts = askAboutUnclear(readings.filter((reading) => doubtful.has(reading.clauseId)), questions, unmatchedQuestion);
  return { readings, rules: rules.kept, questions: [...questions, ...doubts] };
}

/** Makes the chunk reader for one run: every AI call goes into the project's AI log, and progress is reported. */
function chunkReader(project: Project, context: ReadingContext, emit: JobListener): ChunkReader {
  const log = (call: AiCall): void => { project.aiLog.push(call); };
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

/** Lists the clauses no reading answered. */
function findMissing(clauses: Clause[], parts: ReadingChunk[]): Clause[] {
  const missing = new Set(checkReading(clauses, parts.flatMap((part) => part.readings)).missing);
  return clauses.filter((clause) => missing.has(clause.id));
}

/** Builds the placeholder reading for a clause the AI skipped twice; assembleModel adds its question. */
function markUnread(clause: Clause): ReadingChunk {
  return {
    readings: [{ clauseId: clause.id, status: 'unclear', plainSummary: UNREAD_SUMMARY, quotes: [], ruleIds: [] }],
    rules: [],
    questions: [],
  };
}

/** Removes everything a chunk says about the given clauses. */
function withoutClauses(part: ReadingChunk, clauseIds: Set<ClauseId>): ReadingChunk {
  const keep = <T extends { clauseId: ClauseId }>(items: T[]): T[] => items.filter((item) => !clauseIds.has(item.clauseId));
  return { readings: keep(part.readings), rules: keep(part.rules), questions: keep(part.questions) };
}

/** Finds a free id for a rule: its own, or its own with -2, -3 and so on. */
function freeId(base: string, taken: Set<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Renames any rule whose id is already taken, so every rule id in a model is unique. */
function uniqueRuleIds(rules: PolicyRule[]): PolicyRule[] {
  const taken = new Set<string>();
  return rules.map((rule) => {
    const id = freeId(rule.id, taken);
    taken.add(id);
    return id === rule.id ? rule : { ...rule, id };
  });
}

/** Points each reading at its clause's rules; a "rule" reading left with none becomes unclear. */
function linkRules(readings: ClauseReading[], rules: PolicyRule[]): ClauseReading[] {
  return readings.map((reading) => {
    const ruleIds = rules.filter((rule) => rule.clauseId === reading.clauseId).map((rule) => rule.id);
    return { ...reading, ruleIds, status: reading.status === 'rule' && ruleIds.length === 0 ? 'unclear' : reading.status };
  });
}

/** Sorts items by where their clause sits in the document, keeping the order within a clause. */
function byClauseOrder<T extends { clauseId: ClauseId }>(clauses: Clause[], items: T[]): T[] {
  const position = new Map(clauses.map((clause, index) => [clause.id, index]));
  return [...items].sort((a, b) => (position.get(a.clauseId) ?? 0) - (position.get(b.clauseId) ?? 0));
}

/** Joins the chunks into one model: unread clauses get only a placeholder, every unclear clause a question, ids are unique. */
function assembleModel(clauses: Clause[], parts: ReadingChunk[]): PolicyModel {
  const unread = findMissing(clauses, parts);
  const unreadIds = new Set(unread.map((clause) => clause.id));
  const all = [...parts.map((part) => withoutClauses(part, unreadIds)), ...unread.map(markUnread)];
  const rules = uniqueRuleIds(byClauseOrder(clauses, all.flatMap((part) => part.rules)));
  const readings = linkRules(byClauseOrder(clauses, all.flatMap((part) => part.readings)), rules);
  const asked = all.flatMap((part) => part.questions);
  const questions = byClauseOrder(clauses, [...asked, ...askAboutUnclear(readings, asked, unreadQuestion)]);
  return {
    family: 'household_cash_aid',
    clauses,
    readings,
    rules,
    questions: questions.map((question, index) => ({ ...question, id: `Q${index + 1}` })),
  };
}

/** Reads pages into a policy model: split, read in chunks, re-ask once for skipped clauses; AI calls go into project.aiLog. */
export async function runReading(project: Project, pages: string[], emit: JobListener): Promise<Result<PolicyModel>> {
  const clauses = splitClauses(pages);
  const read = chunkReader(project, buildContext(pages, clauses), emit);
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
  const read = model.readings.filter((reading) => reading.plainSummary !== UNREAD_SUMMARY).length;
  return { clauses: model.clauses.length, read, questions: model.questions.length };
}

/** Ends a job with a failed result's plain message and kind. */
function emitFailure(emit: JobListener, failure: Failure): void {
  emit({ type: 'failed', message: failure.error, kind: failure.kind ?? 'unknown' });
}

/** The reading job: reads the pages into version 1 and saves; on failure only the AI log changes. */
async function readIntoVersion(project: Project, input: { pdfName: string; pages: string[] }, emit: JobListener): Promise<void> {
  const read = await runReading(project, input.pages, emit);
  if (read.ok) {
    project.pdfName = input.pdfName;
    project.versions = [{ number: 1, model: read.data, editedClauseIds: [] }];
  }
  const saved = await saveProject(project);
  if (!read.ok) return emitFailure(emit, read);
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
  const text = await extractPdfText(upload.bytes);
  if (!text.ok) return text;
  const input = { pdfName: upload.name, pages: text.data.pages };
  return ok(startJob('reading', projectId, (emit) => readIntoVersion(loaded.data, input, emit)));
}

/** Loads a project with its latest version, which must exist and still be open for answers. */
async function loadOpenVersion(projectId: string): Promise<Result<OpenVersion>> {
  const loaded = await loadProject(projectId);
  if (!loaded.ok) return loaded;
  const version = loaded.data.versions.at(-1);
  if (!version) return fail(NO_POLICY, 'conflict');
  if (version.confirmedAt) return fail(ALREADY_CONFIRMED, 'conflict');
  return ok({ project: loaded.data, version });
}

/** Saves the officer's answer to one question of the latest version. */
export async function answerQuestion(projectId: string, questionId: string, answer: Answer): Promise<Result<Question>> {
  const loaded = await loadOpenVersion(projectId);
  if (!loaded.ok) return loaded;
  const question = loaded.data.version.model.questions.find((q) => q.id === questionId);
  if (!question) return fail(QUESTION_GONE, 'not_found');
  question.answer = answer;
  const saved = await saveProject(loaded.data.project);
  return saved.ok ? ok(question) : saved;
}

/** Swaps in the rewritten rules and readings of the clarified clauses, keeping every rule id unique. */
function mergeAnswers(model: PolicyModel, update: AnswerUpdate, clarified: Set<ClauseId>): PolicyModel {
  const kept = model.rules.filter((rule) => !clarified.has(rule.clauseId));
  const rules = byClauseOrder(model.clauses, uniqueRuleIds([...kept, ...update.rules]));
  const rewritten = new Map(update.readings.map((reading) => [reading.clauseId, reading]));
  const readings = model.readings.map((reading) => rewritten.get(reading.clauseId) ?? reading);
  return { ...model, rules, readings: linkRules(readings, rules) };
}

/** Tells whether a clarified clause came back clear: a reading that isn't unclear, with a rule when it says it sets one. */
function isClear(clauseId: ClauseId, checked: ReadingChunk): boolean {
  const reading = checked.readings.find((r) => r.clauseId === clauseId);
  const hasRule = checked.rules.some((rule) => rule.clauseId === clauseId);
  return reading !== undefined && reading.status !== 'unclear' && (reading.status !== 'rule' || hasRule);
}

/** Checks the AI's rewrite like a reading; any clarified clause that doesn't come back clear stops the confirm. */
function checkUpdate(model: PolicyModel, update: AnswerUpdate, clarified: Set<ClauseId>): Result<AnswerUpdate> {
  const clauses = model.clauses.filter((clause) => clarified.has(clause.id));
  const checked = cleanChunk(clauses, { ...update, questions: [] });
  const unclear = clauses.find((clause) => !isClear(clause.id, checked));
  if (unclear) return fail(`We couldn't apply your answer for clause ${unclear.id}. Please reword it and try again.`, 'unapplied');
  return ok({ rules: checked.rules, readings: checked.readings });
}

/** Rewrites the clauses the officer clarified through the AI; with no clarify answer it makes no AI call. */
async function applyClarifications(project: Project, version: PolicyVersion): Promise<Result<true>> {
  const model = version.model;
  const clarified = new Set(model.questions.filter((q) => q.answer?.kind === 'clarify').map((q) => q.clauseId));
  if (clarified.size === 0) return ok(true);
  const log = (call: AiCall): void => { project.aiLog.push(call); };
  const applied = await applyAnswers(model, model.questions.filter((q) => clarified.has(q.clauseId)), log);
  if (!applied.ok) return applied;
  log(applied.data.call);
  const checked = checkUpdate(model, applied.data.data, clarified);
  if (!checked.ok) return checked;
  version.model = mergeAnswers(model, checked.data, clarified);
  return ok(true);
}

/** Confirms the latest version once every question has an answer, applying clarify answers first and recording the approval. */
export async function confirmReading(projectId: string): Promise<Result<PolicyVersion>> {
  const loaded = await loadOpenVersion(projectId);
  if (!loaded.ok) return loaded;
  const { project, version } = loaded.data;
  if (version.model.questions.some((question) => !question.answer)) return fail(ANSWER_ALL, 'conflict');
  const applied = await applyClarifications(project, version);
  if (!applied.ok) {
    await saveProject(project); // keeps the AI spend; the model, the answers and the open version stay as they were
    return applied;
  }
  version.confirmedAt = new Date().toISOString();
  project.approvals.push({ at: version.confirmedAt, what: `Confirmed the reading of version ${version.number}` });
  const saved = await saveProject(project);
  return saved.ok ? ok(version) : saved;
}
