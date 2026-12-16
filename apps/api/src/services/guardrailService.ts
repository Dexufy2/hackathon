import {
  ApplyGuardrailCommand,
  type ApplyGuardrailCommandInput,
  type ApplyGuardrailCommandOutput,
  type GuardrailAssessment,
} from '@aws-sdk/client-bedrock-runtime';
import { fail, ok, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';
import { bedrockClient, guardrailCostUsd, guardrailFindings, settleSpend, withRetries } from './bedrockService.js';
import { reserveSpend } from './cloudSpend.js';
import { identity } from './identity.js';
import { recordSpend } from './spendLedger.js';

// Screens text with the Bedrock guardrail outside a model call (ApplyGuardrail): an uploaded policy before it is read,
// and AI answers, which reach the officer through a tool call the guardrail never checks. Real policy wording can trip
// the content filters, so a document is refused only for a prompt attack; any other finding on it is logged and let
// through. Plain answers about a policy can trip a denied topic or a weaker content match (2 of 58 saved answers did on
// guardrail version 2), so an answer is refused only for a content filter blocking with high confidence. Every chunk
// sent is charged to the AI budget. Logs name filters and confidence, never the matched text.

export type GuardrailSource = 'INPUT' | 'OUTPUT';
export type GuardrailSend = (input: ApplyGuardrailCommandInput, options?: { abortSignal?: AbortSignal }) => Promise<ApplyGuardrailCommandOutput>;

// Chunks stay far below ApplyGuardrail's request limit; uploads are at most 300,000 characters (documentService), so
// at most 17 chunks. The overlap keeps an attack that crosses a chunk boundary whole in one of the two chunks.
const CHUNK_CHARS = 18_000;
const OVERLAP_CHARS = 200;
const DOCUMENT_BLOCKED = 'The AI safety check found text in this document that tries to give the AI instructions, so it was not read. Remove that text and upload the policy again.';
const ANSWER_BLOCKED = 'The AI safety check stopped this answer. Please try again.';

let sendGuardrail: GuardrailSend = applyOverNetwork;

/** Sends one ApplyGuardrail request over the network. */
async function applyOverNetwork(input: ApplyGuardrailCommandInput, options?: { abortSignal?: AbortSignal }): Promise<ApplyGuardrailCommandOutput> {
  return bedrockClient().send(new ApplyGuardrailCommand(input), options);
}

/** Swaps the ApplyGuardrail call for a fake in tests; call it with nothing to restore the real one. */
export function setApplyGuardrailForTests(fn?: GuardrailSend): void {
  sendGuardrail = fn ?? applyOverNetwork;
}

/** Screens text with the guardrail chunk by chunk, stopping at the first block. Passes at once with the guardrail off or
 * blank text. INPUT (an uploaded document) fails with kind blocked only for a prompt attack, OUTPUT (an AI answer) only
 * for a high-confidence content-filter block; an SDK error or the time limit fails with its own kind. */
export async function screenWithGuardrail(text: string, source: GuardrailSource, purpose: string): Promise<Result<true>> {
  if (!config.guardrail.enabled || !text.trim()) return ok(true);
  const deadline = Date.now() + config.aiTimeoutMs;
  for (const chunk of chunksOf(text)) {
    const checked = await checkChunk(chunk, source, deadline);
    if (!checked.ok) return checked;
    const verdict = judgeCheck(checked.data, source, purpose);
    if (!verdict.ok) return verdict;
  }
  return ok(true);
}

/** Splits text into chunks of at most CHUNK_CHARS, each starting OVERLAP_CHARS before the previous one ended. */
function chunksOf(text: string): string[] {
  const chunks: string[] = [];
  for (let start = 0; ; start += CHUNK_CHARS - OVERLAP_CHARS) {
    chunks.push(text.slice(start, start + CHUNK_CHARS));
    if (start + CHUNK_CHARS >= text.length) return chunks;
  }
}

type ChunkSend = () => Promise<ApplyGuardrailCommandOutput>;

/** Checks one chunk, retrying a throttled, unavailable or timed-out check within the deadline, and charges its text
 * units once: reserved and settled on AWS, added to the local total otherwise. */
async function checkChunk(chunk: string, source: GuardrailSource, deadline: number): Promise<Result<ApplyGuardrailCommandOutput>> {
  const micros = Math.ceil(1e6 * guardrailCostUsd(chunk.length));
  const send: ChunkSend = () => withRetries(() => sendChunk(chunk, source, deadline), deadline);
  try {
    return config.storage === 'aws' ? await sendReserved(micros, send) : await sendRecorded(micros, send);
  } catch (cause) {
    if (identity.getStore()?.signal?.aborted) return fail('Job cancelled', 'cancelled');
    const timedOut = Date.now() >= deadline;
    return failFromError(timedOut ? Object.assign(new Error('Guardrail check timed out'), { name: 'TimeoutError' }) : cause);
  }
}

/** Sends with the charge reserved first in the AWS spend ledger, settled at the full charge once sent, or 0 on failure. */
async function sendReserved(micros: number, send: ChunkSend): Promise<Result<ApplyGuardrailCommandOutput>> {
  const reserved = await reserveSpend(micros);
  if (!reserved.ok) return reserved;
  let spent = 0;
  try {
    const response = await send();
    spent = micros;
    return ok(response);
  } finally {
    await settleSpend(reserved.data, spent);
  }
}

/** Sends, then adds the charge to the local spend total. */
async function sendRecorded(micros: number, send: ChunkSend): Promise<Result<ApplyGuardrailCommandOutput>> {
  const response = await send();
  await recordSpend(micros / 1e6); // a failed save was already logged by writeFileAtomic
  return ok(response);
}

/** Sends one chunk to ApplyGuardrail, aborted when the deadline passes or the job is cancelled. */
async function sendChunk(chunk: string, source: GuardrailSource, deadline: number): Promise<ApplyGuardrailCommandOutput> {
  const signals = [AbortSignal.timeout(Math.max(0, deadline - Date.now()))];
  const jobSignal = identity.getStore()?.signal;
  if (jobSignal) signals.push(jobSignal);
  const input: ApplyGuardrailCommandInput = {
    guardrailIdentifier: config.guardrail.id,
    guardrailVersion: config.guardrail.version,
    source,
    content: [{ text: { text: chunk } }],
  };
  return sendGuardrail(input, { abortSignal: AbortSignal.any(signals) });
}

/** Decides what one guardrail response means for the text: blocked with a plain message, or ok, logging every finding
 * that made the guardrail act by its label alone. */
function judgeCheck(response: ApplyGuardrailCommandOutput, source: GuardrailSource, purpose: string): Result<true> {
  if (response.action !== 'GUARDRAIL_INTERVENED') return ok(true);
  const checks = response.assessments ?? [];
  const labels = [...new Set(checks.flatMap(guardrailFindings).filter((f) => f.action && f.action !== 'NONE').map((f) => f.label))];
  const named = labels.length > 0 ? labels.join(', ') : 'no findings';
  const blocked = source === 'INPUT' ? checks.some(hasPromptAttack) : checks.some(hasSureContentBlock);
  if (!blocked) {
    console.warn(`[civic-zero] The guardrail flagged the ${purpose} (${source}) and it went on unblocked: ${named}.`);
    return ok(true);
  }
  console.warn(`[civic-zero] The guardrail blocked the ${purpose} (${source}): ${named}.`);
  return fail(source === 'INPUT' ? DOCUMENT_BLOCKED : ANSWER_BLOCKED, 'blocked');
}

/** Checks whether the prompt-attack content filter blocked the text. */
function hasPromptAttack(check: GuardrailAssessment): boolean {
  return (check.contentPolicy?.filters ?? []).some((filter) => filter.type === 'PROMPT_ATTACK' && filter.action === 'BLOCKED');
}

/** Checks whether a content filter blocked the text with high confidence. */
function hasSureContentBlock(check: GuardrailAssessment): boolean {
  return (check.contentPolicy?.filters ?? []).some((filter) => filter.action === 'BLOCKED' && filter.confidence === 'HIGH');
}
