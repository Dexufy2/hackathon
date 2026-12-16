import { z } from 'zod';
import {
  ClauseReadingSchema, PolicyRuleSchema, ReadingChunkSchema, ok,
  type AiCall, type Clause, type ClauseId, type PolicyModel, type PolicyRule, type Question, type ReadingChunk, type Result,
} from '@civic/core';
import { callForJson, type OfficerText, type Prompt } from '../bedrockService.js';
import { POLICY_READER_SYSTEM, POLICY_READER_ANSWERS_SYSTEM } from './prompts.js';

// The AI policy reader: reads clauses into rules in the fixed format, rereads clauses the officer rewrote, and
// rewrites clauses the officer clarified. Uses Bedrock prompt caching on system prompts, tool schemas, and static context.

export interface ReadingContext { title: string; definitions: Clause[] }
export type AnswerUpdate = z.infer<typeof AnswerUpdateSchema>;
type SpendLog = (call: AiCall) => void;

// Not registered or given a meta id: z.toJSONSchema must inline everything for Bedrock.
const AnswerUpdateSchema = z.object({ rules: z.array(PolicyRuleSchema), readings: z.array(ClauseReadingSchema) });

/** Formats clauses as labelled blocks of text for a prompt. */
function formatClauses(clauses: Clause[]): string {
  return clauses.map((clause) => `Clause ${clause.id} (page ${clause.page}):\n${clause.text}`).join('\n\n');
}

/** Builds the static cached prefix shared across all chunks of a policy: title and definitions clauses. */
function buildReadCachedContext(context: ReadingContext): string {
  const definitions = context.definitions.length > 0
    ? `\n\nDefinitions that apply to every clause (context only, do not answer for them unless listed below):\n${formatClauses(context.definitions)}`
    : '';
  return `Policy: ${context.title}${definitions}`;
}

/** Builds the dynamic per-chunk prompt containing only the target clauses to read. */
function buildReadPrompt(chunk: Clause[]): string {
  const ids = chunk.map((clause) => clause.id).join(', ');
  return `Read these clauses. Answer for exactly these clause IDs: ${ids}.\n\n${formatClauses(chunk)}`;
}

/** Asks the AI to read one chunk of clauses into readings, rules and questions, with prompt caching enabled. */
export async function readClauses(chunk: Clause[], context: ReadingContext, onSpend?: SpendLog):
  Promise<Result<{ data: ReadingChunk; call: AiCall }>> {
  return callForJson({
    purpose: 'policy reading',
    tier: 'reading',
    system: POLICY_READER_SYSTEM,
    cacheSystem: true,
    cachedContext: buildReadCachedContext(context),
    prompt: buildReadPrompt(chunk),
    schema: ReadingChunkSchema,
    toolName: 'record_reading',
    maxTokens: 8192,
    onSpend,
  });
}

/** Builds the static cached context for rereading: the unchanged policy clauses and their existing rules. */
function buildRereadCachedContext(model: PolicyModel, edited: Clause[]): string {
  const ids = new Set(edited.map((clause) => clause.id));
  const others = model.clauses.filter((clause) => !ids.has(clause.id));
  const otherRules = model.rules.filter((rule) => !ids.has(rule.clauseId));
  return [
    `The rest of the policy, as context only (do not answer for these clauses):\n${formatClauses(others)}`,
    `Rules already read from those clauses (give new rules ids these don't use):\n${JSON.stringify(otherRules)}`,
  ].join('\n\n');
}

/** Builds the dynamic prompt for rereading rewritten clauses. The officer typed the new wording, so it is marked as the
 * officer's words and the guardrail checks it; the unchanged clauses in the cached context stay unchecked. */
function buildRereadPrompt(edited: Clause[]): Prompt {
  const ids = [...new Set(edited.map((clause) => clause.id))];
  const blocks: PromptPart[][] = edited.map((clause) => [`Clause ${clause.id} (page ${clause.page}):\n`, { officer: clause.text }]);
  return [`The officer rewrote these clauses. Read them. Answer for exactly these clause IDs: ${ids.join(', ')}.\n\n`, ...joinParts(blocks, '\n\n')];
}

/** Asks the AI to read the rewritten clauses afresh, with the rest of the model as cached context. */
export async function rereadClauses(model: PolicyModel, edited: Clause[], onSpend?: SpendLog):
  Promise<Result<{ data: ReadingChunk; call: AiCall }>> {
  return callForJson({
    purpose: 'policy rereading',
    tier: 'reading',
    system: POLICY_READER_SYSTEM,
    cacheSystem: true,
    cachedContext: buildRereadCachedContext(model, edited),
    prompt: buildRereadPrompt(edited),
    schema: ReadingChunkSchema,
    toolName: 'record_reading',
    maxTokens: 8192,
    onSpend,
  });
}

type PromptPart = string | OfficerText;

/** Joins prompt pieces with a separator, as Array.join does for plain strings. */
function joinParts(pieces: PromptPart[][], separator: string): PromptPart[] {
  return pieces.flatMap((piece, i) => (i === 0 ? piece : [separator, ...piece]));
}

/** Describes one answered question for the update prompt; a Clarify answer's words are marked as the officer's, so the
 * guardrail checks them and not the clause. */
function describeAnswer(question: Question): PromptPart[] {
  const proposed = question.proposedReading ? ` Proposed reading: ${question.proposedReading}` : '';
  const line = `- ${question.text}${proposed} Officer's answer: ${question.answer?.kind ?? 'none'}`;
  return question.answer?.text ? [`${line}: "`, { officer: question.answer.text }, '"'] : [line];
}

/** Builds the update prompt: each answered clause with its text, current reading, current rules and answers. */
function buildApplyPrompt(model: PolicyModel, answered: Question[]): Prompt {
  const clauseIds = [...new Set(answered.map((question) => question.clauseId))];
  const blocks = clauseIds.map((id) => {
    const clause = model.clauses.filter((c) => c.id === id);
    const reading = model.readings.find((r) => r.clauseId === id);
    const rules = model.rules.filter((rule) => rule.clauseId === id);
    const answers = joinParts(answered.filter((question) => question.clauseId === id).map(describeAnswer), '\n');
    return [`${formatClauses(clause)}\nCurrent reading: ${JSON.stringify(reading ?? null)}\nCurrent rules: ${JSON.stringify(rules)}\nQuestions and answers:\n`, ...answers];
  });
  return [`Update the reading of these clauses, ${clauseIds.join(', ')}, from the officer's answers.\n\n`, ...joinParts(blocks, '\n\n')];
}

/** Serialises a rule without its id and source, so two rules that say the same thing compare equal. */
function contentOf(rule: PolicyRule): string {
  const { id: _id, source: _source, ...content } = rule;
  return JSON.stringify(content);
}

/** Decides a rewritten rule's source: a real change in a clarified clause is the officer's, anything else keeps its earlier source. */
function markSource(rule: PolicyRule, before: PolicyRule[], clarified: Set<ClauseId>): PolicyRule {
  const same = before.find((old) => old.clauseId === rule.clauseId && contentOf(old) === contentOf(rule));
  if (!same && clarified.has(rule.clauseId)) return { ...rule, source: 'officer' };
  const earlier = same ?? before.find((old) => old.clauseId === rule.clauseId && old.id === rule.id);
  return { ...rule, source: earlier?.source ?? 'document' };
}

/** Keeps only the answered clauses' rules and readings, with each rule's source decided by code. Quotes and conditions are checked by the caller. */
function settleUpdate(model: PolicyModel, answered: Question[], update: AnswerUpdate): AnswerUpdate {
  const touched = new Set(answered.map((question) => question.clauseId));
  const clarified = new Set(answered.filter((question) => question.answer?.kind === 'clarify').map((question) => question.clauseId));
  return {
    rules: update.rules.filter((rule) => touched.has(rule.clauseId)).map((rule) => markSource(rule, model.rules, clarified)),
    readings: update.readings.filter((reading) => touched.has(reading.clauseId)),
  };
}

/** Asks the AI to rewrite the clauses the answers touch; only rules a clarify answer changed come back as the officer's. */
export async function applyAnswers(model: PolicyModel, answered: Question[], onSpend?: SpendLog):
  Promise<Result<{ data: AnswerUpdate; call: AiCall }>> {
  const asked = await callForJson({
    purpose: 'policy answers',
    tier: 'reading',
    system: POLICY_READER_ANSWERS_SYSTEM,
    cacheSystem: true,
    prompt: buildApplyPrompt(model, answered),
    schema: AnswerUpdateSchema,
    toolName: 'record_updated_reading',
    maxTokens: 3500,
    onSpend,
  });
  if (!asked.ok) return asked;
  return ok({ data: settleUpdate(model, answered, asked.data.data), call: asked.data.call });
}
