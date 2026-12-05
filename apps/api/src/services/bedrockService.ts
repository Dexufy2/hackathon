import { randomUUID } from 'node:crypto';
import {
  BedrockRuntimeClient, ConverseCommand, type ConverseCommandInput, type ConverseCommandOutput, type ToolInputSchema,
} from '@aws-sdk/client-bedrock-runtime';
import { fromIni } from '@aws-sdk/credential-providers';
import { z } from 'zod';
import { fail, ok, type AiCall, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';

// Bedrock JSON calls: one forced tool call per request, checked with Zod, priced, and returned as an AiCall.

export type ModelTier = 'reasoning' | 'fast';
export type ConverseSend = (input: ConverseCommandInput) => Promise<ConverseCommandOutput>;
export interface JsonRequest<T> {
  purpose: string; tier: ModelTier; system: string; prompt: string;
  schema: z.ZodType<T>; toolName: string; maxTokens: number;
}

interface Attempt { response: ConverseCommandOutput; latencyMs: number }
type Reading<T> = { valid: true; data: T } | { valid: false; issue: string };
interface Answer<T> { attempt: Attempt; reading: Reading<T> }
// Zod's JSON Schema type is wider than the SDK's document type, though every value it holds is plain JSON.
type ToolJsonSchema = ToolInputSchema.JsonMember['json'];

const REQUEST_TIMEOUT_MS = 90_000;
let client: BedrockRuntimeClient | undefined;
let send: ConverseSend = sendToBedrock;

/** Builds the Bedrock client once, on first use, from the SSO profile. */
function getClient(): BedrockRuntimeClient {
  client ??= new BedrockRuntimeClient({
    region: config.awsRegion,
    credentials: fromIni({ profile: config.awsProfile }),
    maxAttempts: 4,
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

/** Sends one request and times it; a thrown SDK error becomes a failed Result. */
async function sendTimed(input: ConverseCommandInput): Promise<Result<Attempt>> {
  const started = Date.now();
  try {
    const response = await send(input);
    return ok({ response, latencyMs: Date.now() - started });
  } catch (cause) {
    return failFromError(cause);
  }
}

/** Reads the tool input from a reply and checks it against the schema. */
function readToolInput<T>(response: ConverseCommandOutput, schema: z.ZodType<T>): Reading<T> {
  const toolUse = response.output?.message?.content?.find((block) => block.toolUse)?.toolUse;
  if (!toolUse) return { valid: false, issue: 'You answered in text. Answer only by calling the tool.' };
  const parsed = schema.safeParse(toolUse.input);
  if (!parsed.success) return { valid: false, issue: z.prettifyError(parsed.error) };
  return { valid: true, data: parsed.data };
}

/** Sends one request and reads its answer; a cut-off answer fails at once instead of retrying. */
async function askOnce<T>(req: JsonRequest<T>, prompt: string): Promise<Result<Answer<T>>> {
  const sent = await sendTimed(buildInput(req, prompt));
  if (!sent.ok) return sent;
  if (sent.data.response.stopReason === 'max_tokens') return fail('The AI answer was cut off', 'invalid_output');
  return ok({ attempt: sent.data, reading: readToolInput(sent.data.response, req.schema) });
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

/** Records the attempts behind one answer as a single AiCall, summing tokens, time and cost. */
function recordCall<T>(req: JsonRequest<T>, attempts: Attempt[], output: T): AiCall {
  const inputTokens = attempts.reduce((sum, a) => sum + (a.response.usage?.inputTokens ?? 0), 0);
  const outputTokens = attempts.reduce((sum, a) => sum + (a.response.usage?.outputTokens ?? 0), 0);
  return {
    id: `ai-${randomUUID().slice(0, 8)}`, purpose: req.purpose, modelId: config.models[req.tier],
    inputTokens, outputTokens, latencyMs: attempts.reduce((sum, a) => sum + a.latencyMs, 0),
    costUsd: estimateCost(req.tier, inputTokens, outputTokens), output, at: new Date().toISOString(),
  };
}

/** Turns an answer into the caller's result, pricing every attempt made, or an invalid_output failure. */
function toResult<T>(req: JsonRequest<T>, answer: Result<Answer<T>>, earlier: Attempt[]): Result<{ data: T; call: AiCall }> {
  if (!answer.ok) return answer;
  const { attempt, reading } = answer.data;
  if (!reading.valid) return fail('The AI answer did not match the expected format.', 'invalid_output');
  return ok({ data: reading.data, call: recordCall(req, [...earlier, attempt], reading.data) });
}

/** Asks a model for JSON through a forced tool call; retries once with the validation error when the answer is malformed. */
export async function callForJson<T>(req: JsonRequest<T>): Promise<Result<{ data: T; call: AiCall }>> {
  const first = await askOnce(req, req.prompt);
  if (!first.ok || first.data.reading.valid) return toResult(req, first, []);
  const second = await askOnce(req, addRetryNote(req.prompt, first.data.reading.issue));
  return toResult(req, second, [first.data.attempt]);
}
