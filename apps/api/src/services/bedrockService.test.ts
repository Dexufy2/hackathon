import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import type { AiCall } from '@civic/core';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { config } from '../config/env.js';
import { callForJson, setSendForTests } from './bedrockService.js';
import { recordSpend, spentSoFar } from './spendLedger.js';

// The running total lives in memory here: no file is touched, and the limiter tests keep their microtask timing.
// The limit is pinned before config loads, so a CIVIC_SPEND_LIMIT_USD in the repo's .env can't change the message.
const ledger = vi.hoisted(() => {
  vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
  return { totalUsd: 0 };
});
vi.mock('./spendLedger.js', () => ({
  spentSoFar: vi.fn(async () => ({ ok: true, data: ledger.totalUsd })),
  recordSpend: vi.fn(async (usd: number) => {
    ledger.totalUsd += usd;
    return { ok: true, data: ledger.totalUsd };
  }),
}));
beforeEach(() => {
  ledger.totalUsd = 0;
  vi.mocked(recordSpend).mockClear();
  vi.mocked(spentSoFar).mockClear();
});
afterAll(() => { vi.unstubAllEnvs(); });

const GreetingSchema = z.object({ greeting: z.string() });
const request = { purpose: 'greeting', tier: 'fast' as const, system: 'Be kind.', prompt: 'Say hello.', schema: GreetingSchema, toolName: 'give_greeting', maxTokens: 300 };
// Every fake reply uses 1000 input and 200 output tokens, priced at the fast tier's configured rate.
const ONE_ATTEMPT_USD = (1000 / 1e6) * config.pricesPerMTok.fast.in + (200 / 1e6) * config.pricesPerMTok.fast.out;

/** Builds a Converse reply whose only content is a call to the greeting tool. */
function reply(input: unknown, stopReason: ConverseCommandOutput['stopReason'] = 'tool_use'): ConverseCommandOutput {
  return {
    output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'give_greeting', input: input as never } }] } },
    stopReason, usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 }, metrics: { latencyMs: 5 }, $metadata: {},
  };
}

/** Reads the user prompt text out of a Converse input. */
function promptOf(input: ConverseCommandInput): string {
  return input.messages?.[0]?.content?.[0]?.text ?? '';
}

describe('callForJson', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); logged.mockRestore(); });

  it('sends one forced tool with the schema and maxTokens only', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    await callForJson(request);
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.modelId).toBe(config.models.fast);
    expect(input.inferenceConfig).toEqual({ maxTokens: 300 });
    expect(input.toolConfig?.toolChoice).toEqual({ tool: { name: 'give_greeting' } });
    const spec = input.toolConfig?.tools?.[0]?.toolSpec;
    expect(spec?.name).toBe('give_greeting');
    expect(JSON.stringify(spec?.inputSchema?.json)).not.toContain('$ref');
    expect(spec?.inputSchema?.json).toMatchObject({ type: 'object', properties: { greeting: { type: 'string' } } });
  });

  it('returns the data and a priced AiCall', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Hello' })));
    const r = await callForJson(request);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.data).toEqual({ greeting: 'Hello' });
    expect(r.data.call).toMatchObject({ purpose: 'greeting', modelId: config.models.fast, inputTokens: 1000, outputTokens: 200, output: { greeting: 'Hello' } });
    expect(r.data.call.costUsd).toBeCloseTo(ONE_ATTEMPT_USD, 10);
  });

  it('retries once when the tool output fails validation', async () => {
    const send = vi.fn().mockResolvedValueOnce(reply({ greeting: 42 })).mockResolvedValueOnce(reply({ greeting: 'Hello' }));
    const onSpend = vi.fn();
    setSendForTests(send);
    const r = await callForJson({ ...request, onSpend });
    expect(send).toHaveBeenCalledTimes(2);
    expect(r).toMatchObject({ ok: true, data: { data: { greeting: 'Hello' } } });
    const retryPrompt = promptOf(send.mock.calls[1]?.[0] as ConverseCommandInput);
    expect(retryPrompt).toContain('Say hello.');
    expect(retryPrompt).toContain('greeting');
    if (!r.ok) return;
    expect(r.data.call).toMatchObject({ inputTokens: 2000, outputTokens: 400 });
    expect(r.data.call.costUsd).toBeCloseTo(2 * ONE_ATTEMPT_USD, 10);
    expect(onSpend).not.toHaveBeenCalled();
  });

  it('gives up with invalid_output when the retry is also invalid, reporting both attempts', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 42 }));
    const onSpend = vi.fn();
    setSendForTests(send);
    expect(await callForJson({ ...request, onSpend })).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(onSpend).toHaveBeenCalledTimes(2);
  });

  it('returns invalid_output when stopReason is max_tokens', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Hel' }, 'max_tokens'));
    setSendForTests(send);
    expect(await callForJson(request)).toEqual({ ok: false, error: 'The AI answer was cut off', kind: 'invalid_output' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('reports a cut-off answer through onSpend once, with its cost', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Hel' }, 'max_tokens')));
    const onSpend = vi.fn<(call: AiCall) => void>();
    await callForJson({ ...request, onSpend });
    expect(onSpend).toHaveBeenCalledTimes(1);
    const spent = onSpend.mock.calls[0]?.[0];
    expect(spent).toMatchObject({ purpose: 'greeting', modelId: config.models.fast, inputTokens: 1000, outputTokens: 200, output: { failed: 'invalid_output', raw: { greeting: 'Hel' } } });
    expect(spent?.costUsd).toBeCloseTo(ONE_ATTEMPT_USD, 10);
  });

  it('reports both attempts when an invalid answer is followed by a cut-off retry', async () => {
    const send = vi.fn().mockResolvedValueOnce(reply({ greeting: 42 })).mockResolvedValueOnce(reply({ greeting: 'Hel' }, 'max_tokens'));
    const onSpend = vi.fn<(call: AiCall) => void>();
    setSendForTests(send);
    expect(await callForJson({ ...request, onSpend })).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(2);
    expect(onSpend.mock.calls.map(([call]) => call.output)).toEqual([
      { failed: 'invalid_output', raw: { greeting: 42 } }, { failed: 'invalid_output', raw: { greeting: 'Hel' } },
    ]);
  });

  it('returns a failure, not a rejection, when the schema cannot become JSON Schema', async () => {
    const send = vi.fn();
    setSendForTests(send);
    const r = await callForJson({ ...request, schema: z.object({ when: z.date() }) });
    expect(r).toMatchObject({ ok: false });
    expect(send).not.toHaveBeenCalled();
  });

  it('returns a failure and reports the spend when the schema throws while checking the answer', async () => {
    const throwing = GreetingSchema.refine(() => { throw new Error('bad refine'); });
    const onSpend = vi.fn<(call: AiCall) => void>();
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Hello' })));
    expect(await callForJson({ ...request, schema: throwing, onSpend })).toMatchObject({ ok: false, kind: 'unknown' });
    expect(onSpend).toHaveBeenCalledTimes(1);
    expect(onSpend.mock.calls[0]?.[0].output).toEqual({ failed: 'unknown', raw: { greeting: 'Hello' } });
  });

  it('returns auth_expired when the token has expired', async () => {
    const onSpend = vi.fn();
    setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('expired'), { name: 'ExpiredTokenException' })));
    expect(await callForJson({ ...request, onSpend })).toMatchObject({ ok: false, kind: 'auth_expired' });
    expect(onSpend).not.toHaveBeenCalled();
  });

  it('returns throttled when Bedrock still throttles after the SDK retries', async () => {
    setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' })));
    expect(await callForJson(request)).toMatchObject({ ok: false, kind: 'throttled' });
  });
});

describe('the app-wide AI budget', () => {
  const USED_UP = 'The AI budget for this app is used up (USD 10.00). Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); logged.mockRestore(); });

  /** The USD each recordSpend call was given, in order. */
  function recorded(): number[] {
    return vi.mocked(recordSpend).mock.calls.map(([usd]) => usd);
  }

  it('refuses a call once the total reaches the limit, without sending it', async () => {
    ledger.totalUsd = config.spendLimitUsd;
    const send = vi.fn();
    const onSpend = vi.fn();
    setSendForTests(send);
    expect(await callForJson({ ...request, onSpend })).toEqual({ ok: false, error: USED_UP, kind: 'budget' });
    expect(send).not.toHaveBeenCalled();
    expect(recordSpend).not.toHaveBeenCalled();
    expect(onSpend).not.toHaveBeenCalled();
  });

  it('still sends a call while the total is just under the limit', async () => {
    ledger.totalUsd = config.spendLimitUsd - 0.0001;
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Hello' })));
    expect(await callForJson(request)).toMatchObject({ ok: true });
  });

  it('records a successful call once, at its cost', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Hello' })));
    const r = await callForJson(request);
    expect(recorded()).toHaveLength(1);
    expect(recorded()[0]).toBeCloseTo(ONE_ATTEMPT_USD, 10);
    expect(r.ok && r.data.call.costUsd).toBeCloseTo(ledger.totalUsd, 10);
  });

  it('records each attempt of a retried call once, adding up to the cost of the call it returns', async () => {
    setSendForTests(vi.fn().mockResolvedValueOnce(reply({ greeting: 42 })).mockResolvedValueOnce(reply({ greeting: 'Hello' })));
    const r = await callForJson(request);
    expect(recorded()).toHaveLength(2);
    expect(r.ok && r.data.call.costUsd).toBeCloseTo(ledger.totalUsd, 10);
  });

  it('records a failed but billed attempt once, at the cost onSpend reports', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Hel' }, 'max_tokens')));
    const onSpend = vi.fn<(call: AiCall) => void>();
    expect(await callForJson({ ...request, onSpend })).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(recorded()).toHaveLength(1);
    expect(recorded()[0]).toBeCloseTo(onSpend.mock.calls[0]?.[0].costUsd ?? Number.NaN, 10);
  });

  it('records both billed attempts when the retry is also invalid', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 42 })));
    await callForJson(request);
    expect(recorded()).toHaveLength(2);
    expect(ledger.totalUsd).toBeCloseTo(2 * ONE_ATTEMPT_USD, 10);
  });

  it('logs one line when the spend total could not be saved, and still returns the answer', async () => {
    vi.mocked(recordSpend).mockResolvedValueOnce({ ok: false, error: 'Something went wrong. Please try again.', kind: 'unknown' });
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Hello' })));
    expect(await callForJson(request)).toMatchObject({ ok: true, data: { data: { greeting: 'Hello' } } });
    expect(logged).toHaveBeenCalledTimes(1);
    expect(String(logged.mock.calls[0]?.[0])).toContain('spend total');
  });

  it('records nothing when the request failed before Bedrock billed it', async () => {
    setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' })));
    expect(await callForJson(request)).toMatchObject({ ok: false, kind: 'throttled' });
    expect(recordSpend).not.toHaveBeenCalled();
  });

  it('checks the budget again before the retry, reporting the billed first attempt', async () => {
    ledger.totalUsd = config.spendLimitUsd - ONE_ATTEMPT_USD / 2;
    const send = vi.fn().mockResolvedValue(reply({ greeting: 42 }));
    const onSpend = vi.fn<(call: AiCall) => void>();
    setSendForTests(send);
    expect(await callForJson({ ...request, onSpend })).toEqual({ ok: false, error: USED_UP, kind: 'budget' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(recorded()).toHaveLength(1);
    expect(onSpend).toHaveBeenCalledTimes(1);
  });

  it('frees the request slot of every refused call', async () => {
    ledger.totalUsd = config.spendLimitUsd;
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    const refused = await Promise.all(Array.from({ length: config.aiConcurrency + 4 }, () => callForJson(request)));
    expect(refused.every((r) => !r.ok && r.kind === 'budget')).toBe(true);
    ledger.totalUsd = 0;
    expect(await callForJson(request)).toMatchObject({ ok: true });
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('the process-wide Bedrock call limit', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); logged.mockRestore(); });

  /** Makes a fake send whose replies wait until released, counting how many are in flight at once. */
  function heldSend(outcome: (n: number) => Promise<ConverseCommandOutput>) {
    const counts = { inFlight: 0, most: 0, started: 0 };
    const releases: (() => void)[] = [];
    const send = vi.fn(async () => {
      const n = counts.started++;
      counts.inFlight += 1;
      counts.most = Math.max(counts.most, counts.inFlight);
      await new Promise<void>((resolve) => releases.push(resolve));
      counts.inFlight -= 1;
      return outcome(n);
    });
    // Releases held replies until every expected call has started and finished; bounded, so a stuck limit fails instead of hanging.
    const drain = async (expected: number): Promise<void> => {
      for (let round = 0; round < 50 && (counts.started < expected || counts.inFlight > 0); round += 1) {
        releases.splice(0).forEach((release) => release());
        await settle();
      }
    };
    return { send, counts, drain };
  }

  /** Lets queued promise callbacks run, so waiting calls can take a freed slot. */
  async function settle(): Promise<void> {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  }

  it(`keeps at most ${config.aiConcurrency} calls in flight across every caller`, async () => {
    const held = heldSend(async () => reply({ greeting: 'Hello' }));
    setSendForTests(held.send);
    const calls = Array.from({ length: 7 }, () => callForJson(request));
    await settle();
    expect(held.counts.started).toBe(config.aiConcurrency);
    await held.drain(7);
    const results = await Promise.all(calls);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(held.counts.most).toBe(config.aiConcurrency);
  });

  it('frees the slot of a call that fails, so waiting calls still run', async () => {
    const throttled = Object.assign(new Error('slow down'), { name: 'ThrottlingException' });
    const held = heldSend(async (n) => { if (n < config.aiConcurrency) throw throttled; return reply({ greeting: 'Hello' }); });
    setSendForTests(held.send);
    const calls = Array.from({ length: config.aiConcurrency + 2 }, () => callForJson(request));
    await held.drain(config.aiConcurrency + 2);
    const results = await Promise.all(calls);
    expect(results.filter((r) => !r.ok)).toHaveLength(config.aiConcurrency);
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    expect(held.counts.most).toBeLessThanOrEqual(config.aiConcurrency);
  });
});
