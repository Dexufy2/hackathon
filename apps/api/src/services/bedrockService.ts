import { randomUUID } from 'node:crypto';
import {
  BedrockRuntimeClient, ConverseCommand, type ConverseCommandInput, type ConverseCommandOutput, type ToolInputSchema,
} from '@aws-sdk/client-bedrock-runtime';
import { fromIni } from '@aws-sdk/credential-providers';
import { z } from 'zod';
import { fail, ok, type AiCall, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';
import { reserveSpend } from './cloudSpend.js';
import { identity } from './identity.js';
import { recordSpend, spentSoFar } from './spendLedger.js';

// Bedrock JSON calls: one forced tool call per request, checked with Zod, priced, and returned as an AiCall.
// Every send first checks the app-wide AI budget, and every billed attempt is added to its running total.

export type ModelTier = 'reasoning' | 'fast';
export type ConverseSend = (input: ConverseCommandInput) => Promise<ConverseCommandOutput>;
export interface JsonRequest<T> {
  purpose: string; tier: ModelTier; system: string; prompt: string;
  schema: z.ZodType<T>; toolName: string; maxTokens: number;
  // Told about each billed attempt that no returned call covers, so a cost cap can count failed calls too.
  onSpend?: (call: AiCall) => void;
}

interface Attempt { response: ConverseCommandOutput; latencyMs: number }
// One round trip: the reply when one came back, what it means, and the issue to retry with when it was malformed.
interface Ask<T> { attempt?: Attempt; verdict: Result<T>; retryIssue?: string }
// Zod's JSON Schema type is wider than the SDK's document type, though every value it holds is plain JSON.
type ToolJsonSchema = ToolInputSchema.JsonMember['json'];

const REQUEST_TIMEOUT_MS = 90_000;
const CUT_OFF = 'The AI answer was cut off';
const MALFORMED = 'The AI answer did not match the expected format.';
let client: BedrockRuntimeClient | undefined;
let send: ConverseSend = sendToBedrock;
// Process-wide limit: at most aiConcurrency requests are on the wire, whichever job sent them.
let inFlight = 0;
const waitingForSlot: (() => void)[] = [];

export function bedrockCredentials(source: 'default' | 'profile', profile: string) {
  return source === 'profile' ? { credentials: fromIni({ profile }) } : {};
}

/** Builds the Bedrock client on first use. */
function getClient(): BedrockRuntimeClient {
  client ??= new BedrockRuntimeClient({
    region: config.awsRegion,
    ...bedrockCredentials(config.credentialSource, config.awsProfile),
    maxAttempts: config.storage === 'aws' ? 1 : 4,
    // disableConcurrentStreams keeps the client's own default for its HTTP/2 handler.
    requestHandler: { requestTimeout: REQUEST_TIMEOUT_MS, disableConcurrentStreams: true },
  });
  return client;
}

/** Sends one Converse request over the network. */
async function sendToBedrock(input: ConverseCommandInput): Promise<ConverseCommandOutput> {
  return getClient().send(new ConverseCommand(input));
}

/** Swaps the network call for a fake in tests; call it with nothing to restore the real one. */
export function setSendForTests(fn?: ConverseSend): void {
  send = fn ?? sendToBedrock;
}

/** Builds the Converse input: the prompt, maxTokens only, and one forced tool whose input is the schema. */
function buildInput<T>(req: JsonRequest<T>, prompt: string): ConverseCommandInput {
  const inputSchema = z.toJSONSchema(req.schema, { target: 'draft-07' }) as ToolJsonSchema;
  return {
    modelId: config.models[req.tier],
    system: [{ text: req.system }],
    messages: [{ role: 'user', content: [{ text: prompt }] }],
    inferenceConfig: { maxTokens: req.maxTokens },
    toolConfig: {
      tools: [{ toolSpec: { name: req.toolName, description: `Give the ${req.purpose} answer as JSON.`, inputSchema: { json: inputSchema } } }],
      toolChoice: { tool: { name: req.toolName } },
    },
  };
}

/** Waits for a free request slot; slots are handed out in the order calls asked for them. */
async function takeSlot(): Promise<void> {
  if (inFlight < config.aiConcurrency) {
    inFlight += 1;
    return;
  }
  await new Promise<void>((resolve) => waitingForSlot.push(resolve));
}

/** Frees a request slot by handing it straight to the next waiting call, if any. */
function freeSlot(): void {
  const next = waitingForSlot.shift();
  if (next) next();
  else inFlight -= 1;
}

/** Refuses a new request once the app's estimated AI spend has reached CIVIC_SPEND_LIMIT_USD. */
async function checkBudget(): Promise<Result<true>> {
  const spent = await spentSoFar();
  if (!spent.ok) return spent;
  if (spent.data < config.spendLimitUsd) return ok(true);
  const limit = config.spendLimitUsd.toFixed(2);
  return fail(`The AI budget for this app is used up (USD ${limit}). Raise CIVIC_SPEND_LIMIT_USD in .env to continue.`, 'budget');
}

/** Adds one billed attempt's estimated cost to the app's running total, logging one line when it wasn't saved. */
async function recordAttemptCost(tier: ModelTier, response: ConverseCommandOutput): Promise<void> {
  if (!response.usage) return;
  const usd = estimateCost(tier, response.usage.inputTokens ?? 0, response.usage.outputTokens ?? 0);
  const recorded = await recordSpend(usd);
  if (recorded.ok) return;
  // A failed write's raw error was already logged by writeFileAtomic; this says what it means for the budget.
  console.error(`[civic-zero] The AI spend total was not saved to spend.json (USD ${usd.toFixed(6)} this call): ${recorded.error} If the app restarts before the next save, that spend is not counted.`);
}

/** Sends one request and times it; a schema that cannot convert or a thrown SDK error becomes a failed Result. */
async function sendOnce<T>(req: JsonRequest<T>, prompt: string): Promise<Result<Attempt>> {
  const started = Date.now();
  try {
    const response = await send(buildInput(req, prompt));
    return ok({ response, latencyMs: Date.now() - started });
  } catch (cause) {
    return failFromError(cause);
  }
}

/** Within a slot: checks the budget, sends one request, and records what the reply cost, so the next caller sees it. */
async function sendTimed<T>(req: JsonRequest<T>, prompt: string): Promise<Result<Attempt>> {
  await takeSlot();
  try {
    if (config.storage === 'aws') {
      if (identity.getStore()?.signal?.aborted) return fail('Job cancelled', 'cancelled');
      // One token per UTF-8 byte plus tool formatting headroom and the full requested output.
      const inputBytes = Buffer.byteLength(JSON.stringify(buildInput(req, prompt)));
      const reserved = await reserveSpend(Math.ceil(1e6 * estimateCost(req.tier, inputBytes + 4096, req.maxTokens)));
      if (!reserved.ok) return reserved;
      const sent = await sendOnce(req, prompt);
      if (sent.ok && sent.data.response.usage) {
        const usage = sent.data.response.usage;
        await reserved.data(Math.ceil(1e6 * estimateCost(req.tier, usage.inputTokens ?? 0, usage.outputTokens ?? 0)));
      }
      return sent;
    }
    const allowed = await checkBudget();
    if (!allowed.ok) return allowed;
    const sent = await sendOnce(req, prompt);
    if (sent.ok) await recordAttemptCost(req.tier, sent.data.response);
    return sent;
  } catch (cause) {
    return failFromError(cause);
  } finally {
    freeSlot();
  }
}

/** Finds the tool input in a reply, or undefined when the model answered in text. */
function toolInputOf(response: ConverseCommandOutput): unknown {
  return response.output?.message?.content?.find((block) => block.toolUse)?.toolUse?.input;
}

/** Checks a reply's tool input against the schema; a malformed answer carries the issue to retry with. */
function judgeReply<T>(response: ConverseCommandOutput, schema: z.ZodType<T>): Omit<Ask<T>, 'attempt'> {
  const input = toolInputOf(response);
  if (input === undefined) return { verdict: fail(MALFORMED, 'invalid_output'), retryIssue: 'You answered in text. Answer only by calling the tool.' };
  try {
    const parsed = schema.safeParse(input);
    if (parsed.success) return { verdict: ok(parsed.data) };
    return { verdict: fail(MALFORMED, 'invalid_output'), retryIssue: z.prettifyError(parsed.error) };
  } catch (cause) {
    return { verdict: failFromError(cause) };
  }
}

/** Sends one request and judges its reply; a cut-off answer fails at once instead of retrying. */
async function askOnce<T>(req: JsonRequest<T>, prompt: string): Promise<Ask<T>> {
  const sent = await sendTimed(req, prompt);
  if (!sent.ok) return { verdict: sent };
  const attempt = sent.data;
  if (attempt.response.stopReason === 'max_tokens') return { attempt, verdict: fail(CUT_OFF, 'invalid_output') };
  return { attempt, ...judgeReply(attempt.response, req.schema) };
}

/** Adds the validation problem to the prompt so the model can correct its answer. */
function addRetryNote(prompt: string, issue: string): string {
  return `${prompt}\n\nYour last answer did not match the required format:\n${issue}\nCall the tool again with a corrected answer.`;
}

/** Estimates the USD cost of a call from its token counts and the tier's list price. */
function estimateCost(tier: ModelTier, inputTokens: number, outputTokens: number): number {
  const price = config.pricesPerMTok[tier];
  return (inputTokens / 1e6) * price.in + (outputTokens / 1e6) * price.out;
}

/** Records attempts as a single AiCall, summing tokens, time and cost. */
function recordCall<T>(req: JsonRequest<T>, attempts: Attempt[], output: unknown): AiCall {
  const inputTokens = attempts.reduce((sum, a) => sum + (a.response.usage?.inputTokens ?? 0), 0);
  const outputTokens = attempts.reduce((sum, a) => sum + (a.response.usage?.outputTokens ?? 0), 0);
  return {
    id: `ai-${randomUUID().slice(0, 8)}`, purpose: req.purpose, modelId: config.models[req.tier],
    inputTokens, outputTokens, latencyMs: attempts.reduce((sum, a) => sum + a.latencyMs, 0),
    costUsd: estimateCost(req.tier, inputTokens, outputTokens), output, at: new Date().toISOString(),
  };
}

/** Reports one failed but billed attempt through onSpend, with its error kind and raw tool input. */
function reportSpend<T>(req: JsonRequest<T>, ask: Ask<T>): void {
  if (!ask.attempt || !req.onSpend || ask.verdict.ok) return;
  const raw = toolInputOf(ask.attempt.response) ?? null;
  req.onSpend(recordCall(req, [ask.attempt], { failed: ask.verdict.kind ?? 'unknown', raw }));
}

/** Turns the asks behind one request into its result: one summed call on success, onSpend per billed attempt on failure. */
function settle<T>(req: JsonRequest<T>, earlier: Ask<T>[], last: Ask<T>): Result<{ data: T; call: AiCall }> {
  const asks = [...earlier, last];
  const attempts = asks.flatMap((a) => (a.attempt ? [a.attempt] : []));
  if (last.verdict.ok) return ok({ data: last.verdict.data, call: recordCall(req, attempts, last.verdict.data) });
  for (const ask of asks) reportSpend(req, ask);
  return last.verdict;
}

/** Asks a model for JSON through a forced tool call; retries once with the validation error when the answer is malformed. */
export async function callForJson<T>(req: JsonRequest<T>): Promise<Result<{ data: T; call: AiCall }>> {
  const first = await askOnce(req, req.prompt);
  if (first.verdict.ok || first.retryIssue === undefined) return settle(req, [], first);
  const second = await askOnce(req, addRetryNote(req.prompt, first.retryIssue));
  return settle(req, [first], second);
}
