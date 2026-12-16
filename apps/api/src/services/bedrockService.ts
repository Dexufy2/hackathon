import { randomUUID } from 'node:crypto';
import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ContentBlock,
  type ConverseCommandInput,
  type ConverseCommandOutput,
  type GuardrailAssessment,
  type SystemContentBlock,
  type Tool,
  type ToolChoice,
  type ToolInputSchema,
} from '@aws-sdk/client-bedrock-runtime';
import { fromIni } from '@aws-sdk/credential-providers';
import { z } from 'zod';
import { fail, ok, type AiCall, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { failFromError } from '../utils/errorParser.js';
import { reserveSpend } from './cloudSpend.js';
import { identity } from './identity.js';
import { recordSpend, spentSoFar } from './spendLedger.js';

// Bedrock JSON calls: one tool call per request (forced, unless the model refuses that), checked with Zod, priced, and returned as an AiCall.
// Every send first checks the app-wide AI budget, and every billed attempt is added to its running total.
// When a tier's model is down (throttled, refused or timed out) the request goes to the tier's backup model from
// config.backups, and the tier keeps using the backup for config.backupCooldownMs before trying its main model again.
// With config.guardrail on, every request carries the Bedrock guardrail, and only the officer's own words are checked
// as input (see promptBlocks); the guardrail's own charge is counted in the spend too (see guardrailRequestCost).
// guardrailService screens text outside a model call with the same client, pricing and finding names.

export type ModelTier = 'reasoning' | 'reading' | 'fast' | 'sim';
export type ConverseSend = (input: ConverseCommandInput, options?: { abortSignal?: AbortSignal }) => Promise<ConverseCommandOutput>;

/** Words the officer typed, such as a chat question or a Clarify answer. With the guardrail on, they are the only input it checks. */
export interface OfficerText { officer: string }
/** A prompt: app text, or app text and the officer's own words in order, read by the model as one text. */
export type Prompt = string | readonly (string | OfficerText)[];

export interface BedrockDocument {
  name: string;
  format: 'pdf';
  bytes: Uint8Array;
  pageCount?: number;
}

export interface JsonRequest<T> {
  purpose: string;
  tier: ModelTier;
  system: string;
  prompt: Prompt;
  schema: z.ZodType<T>;
  toolName: string;
  maxTokens: number;
  // When true, places Bedrock prompt cachePoints on system, tool definition, and cachedContext (when provided).
  cacheSystem?: boolean;
  // Static prefix placed before the dynamic prompt in the user message (and cached when cacheSystem is true).
  cachedContext?: string;
  // Optional Bedrock Converse document block (e.g. sliced PDF pages) prepended to the user message.
  document?: BedrockDocument;
  // Told about each billed attempt that no returned call covers, so a cost cap can count failed calls too.
  onSpend?: (call: AiCall) => void;
  // When false, the request never goes to the tier's backup model, even while the main model is cooling down: it retries
  // the main model and then fails. For tasks whose backup answers are too weak to show.
  allowBackup?: boolean;
}

/** One finding of a guardrail check: what the guardrail did, and its filter type or policy name with any confidence. */
export interface GuardrailFinding { action?: string; label: string }

// The model a request goes to and its list price; backup is true for a tier's backup model.
interface Route { modelId: string; price: { in: number; out: number }; backup: boolean }
interface Attempt { response: ConverseCommandOutput; latencyMs: number; route: Route }
// One round trip: the reply when one came back, what it means, and the issue to retry with when it was malformed.
interface Ask<T> { attempt?: Attempt; verdict: Result<T>; retryIssue?: string }
// Zod's JSON Schema type is wider than the SDK's document type, though every value it holds is plain JSON.
type ToolJsonSchema = ToolInputSchema.JsonMember['json'];

const CUT_OFF = 'The AI answer was cut off';
const MALFORMED = 'The AI answer did not match the expected format.';
const BLOCKED = 'The AI safety check stopped this request. Keep what you type about the policy and its test results, then try again.';
const MAX_DOC_NAME_LENGTH = 100;
const TOKENS_PER_PDF_PAGE_ESTIMATE = 1600;
const BYTES_PER_PDF_PAGE_FALLBACK = 50_000;
const RESERVED_INPUT_HEADROOM_TOKENS = 1024;
const CACHE_READ_RATE = 0.1;
const CACHE_WRITE_RATE = 1.25;
const RETRY_DELAYS_MS = [1_000, 2_000, 4_000] as const;
const RETRYABLE_ERROR_NAMES: ReadonlySet<string> = new Set(['ThrottlingException', 'ServiceUnavailableException']);
const RETRYABLE_OR_TIMEOUT_NAMES: ReadonlySet<string> = new Set([...RETRYABLE_ERROR_NAMES, 'TimeoutError']);
const NO_AWS_IN_TESTS = 'Tests must not call AWS: install a fake with setSendForTests / setApplyGuardrailForTests';
// Guardrail list prices per text unit of up to 1,000 characters: content filters (prompt attack included) $0.15,
// denied topics $0.15 and sensitive information $0.10 per 1,000 units; word filters are free. Version 1 has content
// filters and may have sensitive-information masking; counting all three keeps the estimate on the safe side whatever a
// version turns on: $0.0004 a unit, kept in whole microdollars so the sums stay exact.
const GUARDRAIL_MICROS_PER_TEXT_UNIT = 400;
const GUARDRAIL_TEXT_UNIT_CHARS = 1_000;

let client: BedrockRuntimeClient | undefined;
let send: ConverseSend = sendToBedrock;
// When each tier's main model last failed with an outage, as the time its backup stops being used first.
const mainDownUntil = new Map<ModelTier, number>();
const OUTAGE_KINDS: ReadonlySet<string> = new Set(['throttled', 'model_denied', 'timeout']);
// Process-wide limit: at most aiConcurrency requests are on the wire, whichever job sent them.
let inFlight = 0;
const waitingForSlot: (() => void)[] = [];

export function bedrockCredentials(source: 'default' | 'profile', profile: string) {
  return source === 'profile' ? { credentials: fromIni({ profile }) } : {};
}

/** Sanitizes a document name for Bedrock: alphanumeric, single spaces, hyphens, parentheses, and square brackets only. */
export function sanitizeDocumentName(raw: string): string {
  const cleaned = raw
    .replace(/[^A-Za-z0-9()[\]\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DOC_NAME_LENGTH)
    .trim();
  return cleaned || 'document';
}

/** Builds the Bedrock client on first use; guardrailService shares it. Under Vitest it throws instead, so a test that
 * forgot its fake fails rather than calling AWS. */
export function bedrockClient(): BedrockRuntimeClient {
  if (config.isTestRun) throw new Error(NO_AWS_IN_TESTS);
  client ??= new BedrockRuntimeClient({
    region: config.awsRegion,
    ...bedrockCredentials(config.credentialSource, config.awsProfile),
    // Retries happen in sendOnce so every attempt stays inside the total deadline and spend caps.
    maxAttempts: 1,
    // disableConcurrentStreams keeps the client's own default for its HTTP/2 handler.
    requestHandler: { requestTimeout: config.aiTimeoutMs, disableConcurrentStreams: true },
  });
  return client;
}

/** Sends one Converse request over the network. */
async function sendToBedrock(input: ConverseCommandInput, options?: { abortSignal?: AbortSignal }): Promise<ConverseCommandOutput> {
  return bedrockClient().send(new ConverseCommand(input), options);
}

/** Swaps the network call for a fake in tests; call it with nothing to restore the real one. */
export function setSendForTests(fn?: ConverseSend): void {
  send = fn ?? sendToBedrock;
  mainDownUntil.clear();
}

/** The tier's main model at the tier's configured price. */
function mainRoute(tier: ModelTier): Route {
  return { modelId: config.models[tier], price: config.pricesPerMTok[tier], backup: false };
}

/** The tier's backup model, or undefined when the tier has none. */
function backupRoute(tier: ModelTier): Route | undefined {
  const backup = config.backups[tier];
  return backup ? { ...backup, backup: true } : undefined;
}

/** The backup this request may use: the tier's backup, or undefined when the tier has none or the request turned it off. */
function backupFor<T>(req: JsonRequest<T>): Route | undefined {
  return req.allowBackup === false ? undefined : backupRoute(req.tier);
}

/** Picks where a new request goes: the backup while the main model is cooling down after an outage, else the main model. */
function routeFor<T>(req: JsonRequest<T>): Route {
  const backup = backupFor(req);
  return backup && (mainDownUntil.get(req.tier) ?? 0) > Date.now() ? backup : mainRoute(req.tier);
}

/** The output limit for one request: the caller's, raised for thinking models whose reasoning shares it. */
function maxTokensFor<T>(req: JsonRequest<T>, route: Route): number {
  return Math.max(req.maxTokens, config.minOutputTokens[route.modelId] ?? 0);
}

/** Checks whether prompt cachePoints should be sent: not for the sim tier, Nova models or models that reject them. */
function supportsPromptCaching(tier: ModelTier, modelId: string): boolean {
  return tier !== 'sim' && !modelId.toLowerCase().includes('nova') && !config.noPromptCacheModels.includes(modelId);
}

/** Forces the one tool, except for models that refuse a forced call; those choose, and the prompt says to call it. */
export function toolChoiceFor(modelId: string, toolName: string): ToolChoice {
  return config.autoToolChoiceModels.includes(modelId) ? { auto: {} } : { tool: { name: toolName } };
}

/** Joins a prompt into the one text the model reads, for the input token estimate. */
function promptText(prompt: Prompt): string {
  return typeof prompt === 'string' ? prompt : prompt.map((part) => (typeof part === 'string' ? part : part.officer)).join('');
}

/** Turns the prompt into content blocks. With the guardrail on, the officer's words go in guardContent blocks, so its
 * content filters check only them as input: real policy wording can read like a prompt attack (GR-FP-010). A prompt
 * with no officer words gets one fixed guardContent line naming the request, because with no such block the guardrail
 * checks every message. (Its word filter still reads the other text.) App text between the officer's words stays one
 * text block, so with the guardrail off the request is the same as a plain string prompt. */
function promptBlocks(prompt: Prompt, purpose: string): ContentBlock[] {
  const guarded = config.guardrail.enabled;
  const blocks: ContentBlock[] = [];
  let text = '';
  const flush = (): void => {
    if (text.trim()) blocks.push({ text });
    text = '';
  };
  for (const part of typeof prompt === 'string' ? [prompt] : prompt) {
    if (typeof part === 'string' || !guarded) {
      text += typeof part === 'string' ? part : part.officer;
      continue;
    }
    flush();
    if (part.officer.trim()) blocks.push({ guardContent: { text: { text: part.officer } } });
  }
  flush();
  if (guarded && !blocks.some((block) => block.guardContent)) blocks.push({ guardContent: { text: { text: `Request: ${purpose}.` } } });
  return blocks;
}

/** Estimates the guardrail's charge for checking one text of this many characters, billed in whole 1,000-character
 * text units; 0 with the guardrail off. */
export function guardrailCostUsd(chars: number): number {
  if (!config.guardrail.enabled || chars <= 0) return 0;
  return (Math.ceil(chars / GUARDRAIL_TEXT_UNIT_CHARS) * GUARDRAIL_MICROS_PER_TEXT_UNIT) / 1e6;
}

/** Estimates the guardrail's charge for one request: each guardContent block, the only input it checks, plus the reply's
 * text blocks (it never checks tool call arguments). With no reply yet, the reply counts as one text unit. */
function guardrailRequestCost(prompt: Prompt, purpose: string, response?: ConverseCommandOutput): number {
  const input = promptBlocks(prompt, purpose).reduce((sum, block) => sum + guardrailCostUsd(block.guardContent?.text?.text?.length ?? 0), 0);
  const replyChars = response
    ? (response.output?.message?.content ?? []).reduce((sum, block) => sum + (block.text?.length ?? 0), 0)
    : 1;
  return input + guardrailCostUsd(replyChars);
}

/** Builds the Converse input: optional document/cachedContext, prompt, maxTokens, the answer tool and the guardrail. */
function buildInput<T>(req: JsonRequest<T>, route: Route, prompt: Prompt, useCache: boolean): ConverseCommandInput {
  const inputSchema = z.toJSONSchema(req.schema, { target: 'draft-07' }) as ToolJsonSchema;

  const system: SystemContentBlock[] = [{ text: req.system }];
  if (useCache) system.push({ cachePoint: { type: 'default' } });

  const tools: Tool[] = [
    { toolSpec: { name: req.toolName, description: `Give the ${req.purpose} answer as JSON.`, inputSchema: { json: inputSchema } } },
  ];
  if (useCache) tools.push({ cachePoint: { type: 'default' } });

  const content: ContentBlock[] = [];
  if (req.document) {
    content.push({
      document: {
        format: req.document.format,
        name: sanitizeDocumentName(req.document.name),
        source: { bytes: req.document.bytes },
      },
    });
  }
  if (req.cachedContext) {
    content.push({ text: req.cachedContext });
    if (useCache) content.push({ cachePoint: { type: 'default' } });
  }
  content.push(...promptBlocks(prompt, req.purpose));

  return {
    modelId: route.modelId,
    system,
    messages: [{ role: 'user', content }],
    inferenceConfig: { maxTokens: maxTokensFor(req, route) },
    toolConfig: {
      tools,
      toolChoice: toolChoiceFor(route.modelId, req.toolName),
    },
    // The trace names which filter blocked a request, for the log line in askOnce.
    ...(config.guardrail.enabled
      ? { guardrailConfig: { guardrailIdentifier: config.guardrail.id, guardrailVersion: config.guardrail.version, trace: 'enabled' as const } }
      : {}),
  };
}

/** Checks whether Bedrock rejected prompt caching with a ValidationException mentioning cache / cachePoint. */
function isCacheValidationError(cause: unknown): boolean {
  if (typeof cause !== 'object' || cause === null) return false;
  const name = (cause as { name?: unknown }).name;
  const message = (cause as { message?: unknown }).message;
  return name === 'ValidationException' && typeof message === 'string' && /cache/i.test(message);
}

/** Estimates input tokens safely without JSON.stringify-ing binary document bytes. */
function estimateReservedInputTokens<T>(req: JsonRequest<T>, prompt: Prompt): number {
  const schemaJson = JSON.stringify(z.toJSONSchema(req.schema, { target: 'draft-07' }));
  const textBytes =
    Buffer.byteLength(req.system) +
    Buffer.byteLength(req.cachedContext ?? '') +
    Buffer.byteLength(promptText(prompt)) +
    Buffer.byteLength(schemaJson) +
    Buffer.byteLength(req.toolName) +
    Buffer.byteLength(req.purpose);
  const textTokens = Math.ceil(textBytes / 3);
  const docTokens = req.document
    ? (req.document.pageCount ?? Math.max(1, Math.ceil(req.document.bytes.byteLength / BYTES_PER_PDF_PAGE_FALLBACK))) *
      TOKENS_PER_PDF_PAGE_ESTIMATE
    : 0;
  return textTokens + docTokens + RESERVED_INPUT_HEADROOM_TOKENS;
}

/** Waits for a free request slot until deadline; returns false when the deadline runs out first. */
async function takeSlot(deadline: number): Promise<boolean> {
  if (inFlight < config.aiConcurrency) {
    inFlight += 1;
    return true;
  }
  const remaining = deadline - Date.now();
  if (remaining <= 0) return false;
  return new Promise<boolean>((resolve) => {
    let done = false;
    const onSlot = (): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      const idx = waitingForSlot.indexOf(onSlot);
      if (idx >= 0) waitingForSlot.splice(idx, 1);
      resolve(false);
    }, remaining);
    waitingForSlot.push(onSlot);
  });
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
  return fail('The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue.', 'budget');
}

/** Computes USD cost for one Bedrock TokenUsage block, including cache read/write rates. */
function usageCost(route: Route, usage: ConverseCommandOutput['usage']): number {
  return priceTokens(
    route.price,
    usage?.inputTokens ?? 0,
    usage?.outputTokens ?? 0,
    usage?.cacheReadInputTokens ?? 0,
    usage?.cacheWriteInputTokens ?? 0,
  );
}

/** Estimates what one answered attempt cost: its tokens at its model's price, plus the guardrail's check. */
function attemptCost(prompt: Prompt, purpose: string, attempt: Attempt): number {
  return usageCost(attempt.route, attempt.response.usage) + guardrailRequestCost(prompt, purpose, attempt.response);
}

/** Adds one billed attempt's estimated cost to the app's running total, logging one line when it wasn't saved. */
async function recordAttemptCost(prompt: Prompt, purpose: string, attempt: Attempt): Promise<void> {
  if (!attempt.response.usage) return;
  const usd = attemptCost(prompt, purpose, attempt);
  const recorded = await recordSpend(usd);
  if (recorded.ok) return;
  // A failed write's raw error was already logged by writeFileAtomic; this says what it means for the budget.
  console.error(`[civic-zero] The AI spend total was not saved to spend.json (USD ${usd.toFixed(6)} this call): ${recorded.error} If the app restarts before the next save, that spend is not counted.`);
}

/** Settles a spend reservation at the actual amount. A failed settlement logs only the error's name, never its message
 * or the DynamoDB details it carries. */
export async function settleSpend(settle: (micros: number) => Promise<void>, actualMicros: number): Promise<void> {
  try {
    await settle(actualMicros);
  } catch (settleError) {
    const name = settleError instanceof Error ? settleError.name : 'UnknownError';
    console.error(`[civic-zero] Failed to settle reserved AI spend (${actualMicros} micros):`, { name });
  }
}

/** Builds a TimeoutError matching AWS SDK / Node timeout classification in errorParser. */
function timeoutError(limitMs: number): Error {
  return Object.assign(new Error(`Bedrock request exceeded ${limitMs} ms time limit`), { name: 'TimeoutError' });
}

/** Checks whether a thrown error is a transient error worth retrying: by default throttling or service-unavailable. */
function isRetryableError(cause: unknown, names: ReadonlySet<string> = RETRYABLE_ERROR_NAMES): boolean {
  if (typeof cause !== 'object' || cause === null) return false;
  const name = (cause as { name?: unknown }).name;
  return typeof name === 'string' && names.has(name);
}

/** Sleeps for ms unless the job's abort signal fires first; returns false when aborted. */
async function waitMs(ms: number, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return false;
  return new Promise<boolean>((resolve) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Runs one AWS call, retrying it after 1, 2 and 4 s when it is throttled, unavailable or timed out, as long as the
 * deadline leaves room for the wait. Throws the last error, also when the job is cancelled during a wait. */
export async function withRetries<T>(call: () => Promise<T>, deadline: number): Promise<T> {
  const jobSignal = identity.getStore()?.signal;
  for (let retry = 0; ; retry += 1) {
    try {
      return await call();
    } catch (cause) {
      const delayMs = RETRY_DELAYS_MS[retry];
      const retryable = isRetryableError(cause, RETRYABLE_OR_TIMEOUT_NAMES) && delayMs !== undefined && deadline - Date.now() > delayMs;
      if (!retryable || !(await waitMs(delayMs, jobSignal))) throw cause;
    }
  }
}

/** Runs one send() bounded by the remaining time before deadline and optional job cancellation. */
async function invokeWithinDeadline(
  input: ConverseCommandInput,
  deadline: number,
  jobSignal?: AbortSignal,
): Promise<ConverseCommandOutput> {
  if (jobSignal?.aborted) throw Object.assign(new Error('Job cancelled'), { name: 'AbortError' });
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw timeoutError(config.aiTimeoutMs);

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  const work = send(input, { abortSignal: controller.signal });
  work.catch(() => {});

  const guard = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = timeoutError(config.aiTimeoutMs);
      controller.abort(err);
      reject(err);
    }, remaining);
    if (jobSignal) {
      onAbort = (): void => {
        const err = Object.assign(new Error('Job cancelled'), { name: 'AbortError' });
        controller.abort(err);
        reject(err);
      };
      jobSignal.addEventListener('abort', onAbort, { once: true });
    }
  });

  try {
    return await Promise.race([work, guard]);
  } finally {
    clearTimeout(timer);
    if (jobSignal && onAbort) jobSignal.removeEventListener('abort', onAbort);
  }
}

/** Sends one request and times it; falls back once without cachePoints on cache ValidationException, and retries
 * up to 3 times after 1, 2 and 4 s on throttling or service-unavailable errors without exceeding deadline. A main
 * model the request may leave for a backup is not retried: the backup is its retry, so the request switches without waiting. */
async function sendOnce<T>(req: JsonRequest<T>, route: Route, prompt: Prompt, deadline: number): Promise<Result<Attempt>> {
  const started = Date.now();
  const jobSignal = identity.getStore()?.signal;
  let useCache = Boolean(req.cacheSystem) && supportsPromptCaching(req.tier, route.modelId);
  const retryDelays: readonly number[] = !route.backup && backupFor(req) ? [] : RETRY_DELAYS_MS;

  for (let retry = 0; ; retry += 1) {
    if (jobSignal?.aborted) return fail('Job cancelled', 'cancelled');
    try {
      const response = await invokeWithinDeadline(buildInput(req, route, prompt, useCache), deadline, jobSignal);
      return ok({ response, latencyMs: Date.now() - started, route });
    } catch (cause) {
      if (jobSignal?.aborted) return fail('Job cancelled', 'cancelled');
      if (useCache && isCacheValidationError(cause)) {
        useCache = false;
        retry -= 1;
        continue;
      }
      const delayMs = retryDelays[retry];
      if (!isRetryableError(cause) || delayMs === undefined || deadline - Date.now() <= delayMs) {
        return failFromError(cause);
      }
      const waited = await waitMs(delayMs, jobSignal);
      if (!waited) return fail('Job cancelled', 'cancelled');
    }
  }
}

/** Within a slot: checks the budget, sends one request, and records what the reply cost, so the next caller sees it. */
async function sendTimed<T>(req: JsonRequest<T>, route: Route, prompt: Prompt, deadline: number): Promise<Result<Attempt>> {
  if (!(await takeSlot(deadline))) return failFromError(timeoutError(config.aiTimeoutMs));
  try {
    if (config.storage === 'aws') {
      if (identity.getStore()?.signal?.aborted) return fail('Job cancelled', 'cancelled');
      const reservedInput = estimateReservedInputTokens(req, prompt);
      const reservedUsd = priceTokens(route.price, reservedInput, maxTokensFor(req, route)) + guardrailRequestCost(prompt, req.purpose);
      const reserved = await reserveSpend(Math.ceil(1e6 * reservedUsd));
      if (!reserved.ok) return reserved;
      let actualMicros = 0;
      try {
        const sent = await sendOnce(req, route, prompt, deadline);
        if (sent.ok && sent.data.response.usage) actualMicros = Math.ceil(1e6 * attemptCost(prompt, req.purpose, sent.data));
        return sent;
      } finally {
        await settleSpend(reserved.data, actualMicros);
      }
    }
    const allowed = await checkBudget();
    if (!allowed.ok) return allowed;
    const sent = await sendOnce(req, route, prompt, deadline);
    if (sent.ok) await recordAttemptCost(prompt, req.purpose, sent.data);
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

/** Lists one guardrail check's findings by action and label, such as BLOCKED "PROMPT_ATTACK HIGH": the filter type or
 * policy name and, for a content filter, its confidence; never the matched text. */
export function guardrailFindings(check: GuardrailAssessment): GuardrailFinding[] {
  const findings: { action?: string; type?: string; name?: string; confidence?: string }[] = [
    ...(check.contentPolicy?.filters ?? []),
    ...(check.topicPolicy?.topics ?? []),
    ...(check.wordPolicy?.customWords ?? []).map(({ action }) => ({ action, type: 'CUSTOM_WORDS' })),
    ...(check.wordPolicy?.managedWordLists ?? []).map(({ action, type }) => ({ action, type })),
    ...(check.sensitiveInformationPolicy?.piiEntities ?? []).map(({ action, type }) => ({ action, type })),
    ...(check.sensitiveInformationPolicy?.regexes ?? []).map(({ action, name }) => ({ action, name })),
    ...(check.contextualGroundingPolicy?.filters ?? []),
  ];
  return findings.map((finding) => ({
    action: finding.action,
    label: [finding.name ?? finding.type ?? 'unknown', finding.confidence].filter(Boolean).join(' '),
  }));
}

/** Names the guardrail filters that blocked a request, from its trace: where each was found (input or output) and its
 * label; never the matched text. */
function blockedFilters(response: ConverseCommandOutput): string {
  const trace = response.trace?.guardrail;
  const checks: [string, GuardrailAssessment][] = [
    ...Object.values(trace?.inputAssessment ?? {}).map((check): [string, GuardrailAssessment] => ['input', check]),
    ...Object.values(trace?.outputAssessments ?? {}).flat().map((check): [string, GuardrailAssessment] => ['output', check]),
  ];
  const names = checks.flatMap(([source, check]) => guardrailFindings(check)
    .filter((finding) => finding.action === 'BLOCKED')
    .map((finding) => `${source} ${finding.label}`));
  return names.length > 0 ? [...new Set(names)].join(', ') : 'no trace';
}

/** Sends one request and judges its reply. A cut-off answer fails at once with kind max_tokens, and a guardrail block
 * with kind blocked, instead of retrying: a block replaces the answer with the guardrail's message, so no tool call
 * comes back. When the guardrail only masked details, the tool call is still there and is judged as usual. */
async function askOnce<T>(req: JsonRequest<T>, route: Route, prompt: Prompt, deadline: number): Promise<Ask<T>> {
  const sent = await sendTimed(req, route, prompt, deadline);
  if (!sent.ok) return { verdict: sent };
  const attempt = sent.data;
  if (attempt.response.stopReason === 'max_tokens') return { attempt, verdict: fail(CUT_OFF, 'max_tokens') };
  if (attempt.response.stopReason === 'guardrail_intervened' && toolInputOf(attempt.response) === undefined) {
    console.warn(`[civic-zero] The guardrail blocked the ${req.purpose} request (${req.tier}, ${route.modelId}): ${blockedFilters(attempt.response)}.`);
    return { attempt, verdict: fail(BLOCKED, 'blocked') };
  }
  return { attempt, ...judgeReply(attempt.response, req.schema) };
}

/** Adds the validation problem to the prompt so the model can correct its answer. */
function addRetryNote(prompt: Prompt, issue: string): Prompt {
  const note = `\n\nYour last answer did not match the required format:\n${issue}\nCall the tool again with a corrected answer.`;
  return typeof prompt === 'string' ? `${prompt}${note}` : [...prompt, note];
}

/** Estimates the USD cost of a call from its token counts and the tier's list price, including prompt cache rates. */
export function estimateCost(
  tier: ModelTier,
  inputTokens: number,
  outputTokens: number,
  cacheReadInputTokens = 0,
  cacheWriteInputTokens = 0,
): number {
  return priceTokens(config.pricesPerMTok[tier], inputTokens, outputTokens, cacheReadInputTokens, cacheWriteInputTokens);
}

/** Prices token counts at one model's list price, including prompt cache rates. */
function priceTokens(
  price: { in: number; out: number },
  inputTokens: number,
  outputTokens: number,
  cacheReadInputTokens = 0,
  cacheWriteInputTokens = 0,
): number {
  return (
    (inputTokens / 1e6) * price.in +
    (cacheReadInputTokens / 1e6) * price.in * CACHE_READ_RATE +
    (cacheWriteInputTokens / 1e6) * price.in * CACHE_WRITE_RATE +
    (outputTokens / 1e6) * price.out
  );
}

/** Records attempts as a single AiCall, summing tokens, time and cache-aware cost with the guardrail's charge. A retry's
 * note is never guarded, so every attempt's guarded text is the request's own. */
function recordCall<T>(req: JsonRequest<T>, attempts: Attempt[], output: unknown): AiCall {
  const regularInput = attempts.reduce((sum, a) => sum + (a.response.usage?.inputTokens ?? 0), 0);
  const cacheRead = attempts.reduce((sum, a) => sum + (a.response.usage?.cacheReadInputTokens ?? 0), 0);
  const cacheWrite = attempts.reduce((sum, a) => sum + (a.response.usage?.cacheWriteInputTokens ?? 0), 0);
  const outputTokens = attempts.reduce((sum, a) => sum + (a.response.usage?.outputTokens ?? 0), 0);
  const answeredBy = attempts.at(-1)?.route ?? mainRoute(req.tier);
  return {
    id: `ai-${randomUUID().slice(0, 8)}`,
    purpose: req.purpose,
    modelId: answeredBy.modelId,
    inputTokens: regularInput + cacheRead + cacheWrite,
    outputTokens,
    latencyMs: attempts.reduce((sum, a) => sum + a.latencyMs, 0),
    costUsd: attempts.reduce((sum, a) => sum + attemptCost(req.prompt, req.purpose, a), 0),
    output,
    at: new Date().toISOString(),
    ...(answeredBy.backup ? { backup: true } : {}),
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

/** Asks once on the route; when the main model is down, marks it down and asks the tier's backup instead, if the
 * request may use one. */
async function askWithBackup<T>(req: JsonRequest<T>, route: Route, prompt: Prompt, deadline: number): Promise<Ask<T>> {
  const ask = await askOnce(req, route, prompt, deadline);
  const backup = backupFor(req);
  if (ask.verdict.ok || route.backup || !backup || !OUTAGE_KINDS.has(ask.verdict.kind ?? '')) return ask;
  mainDownUntil.set(req.tier, Date.now() + config.backupCooldownMs);
  console.warn(`[civic-zero] ${route.modelId} is unavailable (${ask.verdict.kind}); the ${req.purpose} request goes to the backup model ${backup.modelId}.`);
  return askOnce(req, backup, prompt, deadline);
}

/** Asks a model for JSON through a forced tool call; retries once with the validation error when the answer is malformed. */
export async function callForJson<T>(req: JsonRequest<T>): Promise<Result<{ data: T; call: AiCall }>> {
  // One time limit covers the whole request, the backup included, so a switch never outlasts the Lambda.
  const deadline = Date.now() + config.aiTimeoutMs;
  const first = await askWithBackup(req, routeFor(req), req.prompt, deadline);
  if (first.verdict.ok || first.retryIssue === undefined) return settle(req, [], first);
  // The retry stays on the model that gave the malformed answer.
  const second = await askWithBackup(req, first.attempt?.route ?? routeFor(req), addRetryNote(req.prompt, first.retryIssue), deadline);
  return settle(req, [first], second);
}
