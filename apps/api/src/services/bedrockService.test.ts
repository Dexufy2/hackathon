import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import type { AiCall } from '@civic/core';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { config } from '../config/env.js';
import { callForJson, estimateCost, sanitizeDocumentName, setSendForTests, toolChoiceFor } from './bedrockService.js';
import { recordSpend, spentSoFar } from './spendLedger.js';

// The running total lives in memory here: no file is touched, and the limiter tests keep their microtask timing.
// The limit is pinned before config loads, so a CIVIC_SPEND_LIMIT_USD in the repo's .env can't change the message, and
// the guardrail is pinned off (bedrockService.guardrail.test.ts covers it on).
const ledger = vi.hoisted(() => {
  vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
  vi.stubEnv('CIVIC_GUARDRAIL_ID', '');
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
function reply(
  input: unknown,
  stopReason: ConverseCommandOutput['stopReason'] = 'tool_use',
  usage: ConverseCommandOutput['usage'] = { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 },
): ConverseCommandOutput {
  return {
    output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'give_greeting', input: input as never } }] } },
    stopReason, usage, metrics: { latencyMs: 5 }, $metadata: {},
  };
}

/** Reads the user prompt text out of a Converse input. */
function promptOf(input: ConverseCommandInput): string {
  const blocks = input.messages?.[0]?.content ?? [];
  return blocks.filter((b) => 'text' in b && typeof b.text === 'string').map((b) => b.text).join('\n');
}

describe('callForJson', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); logged.mockRestore(); });

  it('refuses to reach AWS under Vitest when no fake is installed', async () => {
    setSendForTests();
    expect(await callForJson(request)).toMatchObject({ ok: false, kind: 'unknown' });
    expect(JSON.stringify(logged.mock.calls)).toContain('Tests must not call AWS: install a fake with setSendForTests / setApplyGuardrailForTests');
  });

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

  it('sends no guardrail and no guardContent when the guardrail is off, so officer words stay in one text block', async () => {
    expect(config.guardrail.enabled).toBe(false);
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    await callForJson({ ...request, prompt: ['Question: ', { officer: 'Who is covered?' }, '\nAnswer briefly.'] });
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.guardrailConfig).toBeUndefined();
    expect(input.messages?.[0]?.content).toEqual([{ text: 'Question: Who is covered?\nAnswer briefly.' }]);
  });

  it('lets a model that refuses a forced tool call choose, and forces the tool for every other model', async () => {
    expect(toolChoiceFor('global.anthropic.claude-sonnet-5-5', 'give_greeting')).toEqual({ auto: {} });
    expect(toolChoiceFor(config.models.fast, 'give_greeting')).toEqual({ tool: { name: 'give_greeting' } });
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    await callForJson({ ...request, tier: 'reading' });
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.modelId).toBe(config.models.reading);
    expect(input.toolConfig?.toolChoice).toEqual(toolChoiceFor(config.models.reading, 'give_greeting'));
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

  it('returns max_tokens (distinct from invalid_output) without retrying when stopReason is max_tokens', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Hel' }, 'max_tokens'));
    setSendForTests(send);
    expect(await callForJson(request)).toEqual({ ok: false, error: 'The AI answer was cut off', kind: 'max_tokens' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('reports a cut-off answer through onSpend once, with kind max_tokens and its cost', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Hel' }, 'max_tokens')));
    const onSpend = vi.fn<(call: AiCall) => void>();
    await callForJson({ ...request, onSpend });
    expect(onSpend).toHaveBeenCalledTimes(1);
    const spent = onSpend.mock.calls[0]?.[0];
    expect(spent).toMatchObject({ purpose: 'greeting', modelId: config.models.fast, inputTokens: 1000, outputTokens: 200, output: { failed: 'max_tokens', raw: { greeting: 'Hel' } } });
    expect(spent?.costUsd).toBeCloseTo(ONE_ATTEMPT_USD, 10);
  });

  it('reports both attempts when an invalid answer is followed by a cut-off retry', async () => {
    const send = vi.fn().mockResolvedValueOnce(reply({ greeting: 42 })).mockResolvedValueOnce(reply({ greeting: 'Hel' }, 'max_tokens'));
    const onSpend = vi.fn<(call: AiCall) => void>();
    setSendForTests(send);
    expect(await callForJson({ ...request, onSpend })).toMatchObject({ ok: false, kind: 'max_tokens' });
    expect(onSpend).toHaveBeenCalledTimes(2);
    expect(onSpend.mock.calls.map(([call]) => call.output)).toEqual([
      { failed: 'invalid_output', raw: { greeting: 42 } }, { failed: 'max_tokens', raw: { greeting: 'Hel' } },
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

  it('returns throttled when Bedrock still throttles after all retries', async () => {
    vi.useFakeTimers();
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const send = vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' }));
      setSendForTests(send);
      const pending = callForJson(request);
      await vi.runAllTimersAsync();
      expect(await pending).toMatchObject({ ok: false, kind: 'throttled' });
      // One try on the main model, which switches at once, then the backup with its 3 retries.
      expect(send).toHaveBeenCalledTimes(5);
      expect(send.mock.calls.map((c) => (c[0] as ConverseCommandInput).modelId)).toEqual([
        config.models.fast, ...Array(4).fill(config.backups.fast?.modelId),
      ]);
    } finally {
      warned.mockRestore();
      vi.useRealTimers();
    }
  });

  it('routes the sim tier to Nova 2 Lite, prices at $0.41/1M in and $3.39/1M out, and strips cachePoint blocks', async () => {
    const usage = { inputTokens: 2800, outputTokens: 1400, totalTokens: 4200 };
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Halo' }, 'tool_use', usage));
    setSendForTests(send);

    const r = await callForJson({
      ...request,
      purpose: 'citizen simulation',
      tier: 'sim',
      cacheSystem: true,
      cachedContext: 'Policy context for simulation',
      maxTokens: 4096,
    });
    if (!r.ok) throw new Error(r.error);

    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.modelId).toBe('global.amazon.nova-2-lite-v1:0');
    // Nova 2 Lite strips cachePoint from system, tools, and messages while preserving cachedContext text.
    expect(input.system).toEqual([{ text: 'Be kind.' }]);
    expect(input.toolConfig?.tools).toHaveLength(1);
    expect(input.messages?.[0]?.content).toEqual([
      { text: 'Policy context for simulation' },
      { text: 'Say hello.' },
    ]);
    expect(JSON.stringify(input)).not.toContain('cachePoint');

    // Exact Nova 2 Lite cost: (2800/1e6)*0.41 + (1400/1e6)*3.39 = 0.001148 + 0.004746 = 0.005894 USD.
    const expectedUsd = estimateCost('sim', 2800, 1400);
    expect(expectedUsd).toBeCloseTo(0.005894, 10);
    expect(r.data.call.costUsd).toBeCloseTo(0.005894, 10);
    expect(r.data.call.modelId).toBe('global.amazon.nova-2-lite-v1:0');
    expect(ledger.totalUsd).toBeCloseTo(0.005894, 10);
  });

  it('reserves and settles AWS spend with try/finally for the sim tier (both success and failure)', async () => {
    vi.resetModules();
    vi.stubEnv('CIVIC_AUTH_MODE', 'cognito');
    vi.stubEnv('CIVIC_STORAGE', 'aws');
    vi.stubEnv('CIVIC_TABLE', 'state');
    vi.stubEnv('CIVIC_DATA_BUCKET', 'bucket');
    vi.stubEnv('COGNITO_USER_POOL_ID', 'ap-southeast-5_test');
    vi.stubEnv('COGNITO_CLIENT_ID', 'client');
    vi.stubEnv('COGNITO_DOMAIN', 'https://test.invalid');

    const reservations: number[] = [];
    const settlements: number[] = [];
    const reserveSpend = vi.fn(async (micros: number) => {
      reservations.push(micros);
      return {
        ok: true as const,
        data: vi.fn(async (actual: number) => { settlements.push(actual); }),
      };
    });
    vi.doMock('./cloudSpend.js', () => ({ reserveSpend }));

    try {
      const awsBedrock = await import('./bedrockService.js');
      const { identity } = await import('./identity.js');

      awsBedrock.setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Sim OK' }, 'tool_use', {
        inputTokens: 2800,
        outputTokens: 1400,
        totalTokens: 4200,
      })));
      const okRes = await identity.run({ owner: 'alice', operation: 'job-sim' }, () =>
        awsBedrock.callForJson({ ...request, tier: 'sim', maxTokens: 4096 }),
      );
      expect(okRes.ok).toBe(true);
      // Actual Nova 2 Lite cost: $0.005894 -> 5894 micros
      expect(settlements).toEqual([5894]);
      // Reservation stays tiny (~$0.014 = 14,000 micros)
      expect(reservations[0]).toBeGreaterThan(5894);
      expect(reservations[0]).toBeLessThan(20_000);

      // Throttled sim call -> must refund 100% (settle(0)) after retries without multiplying reservations
      vi.useFakeTimers();
      try {
        awsBedrock.setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('throttled'), { name: 'ThrottlingException' })));
        const pending = identity.run({ owner: 'alice', operation: 'job-sim' }, () =>
          awsBedrock.callForJson({ ...request, tier: 'sim', maxTokens: 4096 }),
        );
        await vi.runAllTimersAsync();
        const errRes = await pending;
        expect(errRes).toMatchObject({ ok: false, kind: 'throttled' });
        expect(settlements).toEqual([5894, 0]);
      } finally {
        vi.useRealTimers();
      }
    } finally {
      vi.doUnmock('./cloudSpend.js');
      vi.unstubAllEnvs();
      vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
      vi.resetModules();
    }
  });
});

describe('prompt caching, document blocks, and cache pricing', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); logged.mockRestore(); });

  it('appends cachePoint to system, tools, and cachedContext when cacheSystem is true', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    const r = await callForJson({ ...request, cacheSystem: true, cachedContext: 'Policy: SKAS 2026\nDefinitions: ...' });
    expect(r.ok).toBe(true);
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.system).toEqual([{ text: 'Be kind.' }, { cachePoint: { type: 'default' } }]);
    expect(input.toolConfig?.tools).toHaveLength(2);
    expect(input.toolConfig?.tools?.[1]).toEqual({ cachePoint: { type: 'default' } });
    expect(input.messages?.[0]?.content).toEqual([
      { text: 'Policy: SKAS 2026\nDefinitions: ...' },
      { cachePoint: { type: 'default' } },
      { text: 'Say hello.' },
    ]);
  });

  it('falls back once without cachePoints when Bedrock throws ValidationException mentioning cachePoint', async () => {
    const cacheErr = Object.assign(new Error('Invalid cachePoint configuration for this model'), { name: 'ValidationException' });
    const send = vi.fn()
      .mockRejectedValueOnce(cacheErr)
      .mockResolvedValueOnce(reply({ greeting: 'Fallback OK' }));
    setSendForTests(send);

    const r = await callForJson({ ...request, cacheSystem: true, cachedContext: 'Static context' });
    expect(r).toMatchObject({ ok: true, data: { data: { greeting: 'Fallback OK' } } });
    expect(send).toHaveBeenCalledTimes(2);

    const first = send.mock.calls[0]?.[0] as ConverseCommandInput;
    const second = send.mock.calls[1]?.[0] as ConverseCommandInput;
    expect(first.system).toHaveLength(2);
    expect(second.system).toEqual([{ text: 'Be kind.' }]);
    expect(second.toolConfig?.tools).toHaveLength(1);
    expect(second.messages?.[0]?.content).toEqual([{ text: 'Static context' }, { text: 'Say hello.' }]);
  });

  it('does not retry cache fallback on unrelated ValidationException', async () => {
    const otherErr = Object.assign(new Error('maxTokens exceeds model limit'), { name: 'ValidationException' });
    const send = vi.fn().mockRejectedValue(otherErr);
    setSendForTests(send);
    const r = await callForJson({ ...request, cacheSystem: true });
    expect(r.ok).toBe(false);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('prepends a sanitized PDF document block to user message content', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Read PDF' }));
    setSendForTests(send);
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);
    const r = await callForJson({
      ...request,
      document: { name: 'my_policy.v2/final (2026) [BM]!.pdf', format: 'pdf', bytes: pdfBytes, pageCount: 2 },
    });
    expect(r.ok).toBe(true);
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.messages?.[0]?.content?.[0]).toEqual({
      document: {
        format: 'pdf',
        name: 'my policy v2 final (2026) [BM] pdf',
        source: { bytes: pdfBytes },
      },
    });
    expect(input.messages?.[0]?.content?.[1]).toEqual({ text: 'Say hello.' });
  });

  it('sanitizes tricky document names strictly per Bedrock rules', () => {
    expect(sanitizeDocumentName('___...///')).toBe('document');
    expect(sanitizeDocumentName('a   b\t\nc.pdf')).toBe('a b c pdf');
    expect(sanitizeDocumentName('SKAS-2026 (Draft) [v1]')).toBe('SKAS-2026 (Draft) [v1]');
  });

  it('prices cacheReadInputTokens at 0.1x and cacheWriteInputTokens at 1.25x input rate', async () => {
    const usage = {
      inputTokens: 500,
      cacheReadInputTokens: 2000,
      cacheWriteInputTokens: 1000,
      outputTokens: 300,
      totalTokens: 3800,
    };
    setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Cached' }, 'tool_use', usage)));
    const r = await callForJson({ ...request, tier: 'reasoning', cacheSystem: true });
    if (!r.ok) throw new Error(r.error);
    const expectedUsd = estimateCost('reasoning', 500, 300, 2000, 1000);
    // 500*3 + 2000*0.3 + 1000*3.75 + 300*15 = 1500 + 600 + 3750 + 4500 = 10350 / 1e6 = 0.01035
    expect(expectedUsd).toBeCloseTo(0.01035, 10);
    expect(r.data.call.costUsd).toBeCloseTo(expectedUsd, 10);
    expect(r.data.call.inputTokens).toBe(3500);
    expect(ledger.totalUsd).toBeCloseTo(expectedUsd, 10);
  });

  it('reserves bounded spend in AWS mode without JSON.stringify-ing binary PDF bytes', async () => {
    vi.resetModules();
    vi.stubEnv('CIVIC_AUTH_MODE', 'cognito');
    vi.stubEnv('CIVIC_STORAGE', 'aws');
    vi.stubEnv('CIVIC_TABLE', 'state');
    vi.stubEnv('CIVIC_DATA_BUCKET', 'bucket');
    vi.stubEnv('COGNITO_USER_POOL_ID', 'ap-southeast-5_test');
    vi.stubEnv('COGNITO_CLIENT_ID', 'client');
    vi.stubEnv('COGNITO_DOMAIN', 'https://test.invalid');

    const settle = vi.fn(async () => {});
    const reserveSpend = vi.fn(async () => ({ ok: true as const, data: settle }));
    vi.doMock('./cloudSpend.js', () => ({ reserveSpend }));

    try {
      const awsBedrock = await import('./bedrockService.js');
      const { identity } = await import('./identity.js');
      awsBedrock.setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Scanned' }, 'tool_use', {
        inputTokens: 4000,
        cacheReadInputTokens: 1000,
        cacheWriteInputTokens: 0,
        outputTokens: 500,
        totalTokens: 5500,
      })));

      // 4 MB binary PDF with 4 pages: JSON.stringify would explode to ~16M chars (~$16 reservation > $1 cap!).
      const bigPdfBytes = new Uint8Array(4 * 1024 * 1024).fill(42);
      const res = await identity.run({ owner: 'alice', operation: 'job-1' }, () =>
        awsBedrock.callForJson({
          ...request,
          tier: 'fast',
          maxTokens: 6000,
          document: { name: 'big.pdf', format: 'pdf', bytes: bigPdfBytes, pageCount: 4 },
        }),
      );

      expect(res.ok).toBe(true);
      expect(reserveSpend).toHaveBeenCalledTimes(1);
      const reservedMicros = (reserveSpend.mock.calls[0] as unknown as [number])[0];
      // 4 pages * 1600 tokens + ceil(textBytes/3) + 1024 = ~7600 input ($0.0076) + 6000 out ($0.03) = ~$0.038 (38,000 micros), far below $1!
      expect(reservedMicros).toBeLessThan(50_000);
      expect(settle).toHaveBeenCalledTimes(1);
      // Actual Haiku cost: 4000*$1 + 1000*$0.1 + 500*$5 = $0.0066 -> 6600 micros
      expect((settle.mock.calls[0] as unknown as [number])[0]).toBe(6600);
    } finally {
      vi.doUnmock('./cloudSpend.js');
      vi.unstubAllEnvs();
      vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
      vi.resetModules();
    }
  });

  it('refunds 100% of reserved spend (settle(0)) on failed, throttled, or missing-usage AWS calls without masking errors', async () => {
    vi.resetModules();
    vi.stubEnv('CIVIC_AUTH_MODE', 'cognito');
    vi.stubEnv('CIVIC_STORAGE', 'aws');
    vi.stubEnv('CIVIC_TABLE', 'state');
    vi.stubEnv('CIVIC_DATA_BUCKET', 'bucket');
    vi.stubEnv('COGNITO_USER_POOL_ID', 'ap-southeast-5_test');
    vi.stubEnv('COGNITO_CLIENT_ID', 'client');
    vi.stubEnv('COGNITO_DOMAIN', 'https://test.invalid');

    const settlements: number[] = [];
    const reserveSpend = vi.fn(async () => ({
      ok: true as const,
      data: vi.fn(async (actual: number) => { settlements.push(actual); }),
    }));
    vi.doMock('./cloudSpend.js', () => ({ reserveSpend }));

    try {
      const awsBedrock = await import('./bedrockService.js');
      const { identity } = await import('./identity.js');

      // 1. Throttled Bedrock call -> must settle to 0 (zero leak!)
      vi.useFakeTimers();
      try {
        awsBedrock.setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('throttled'), { name: 'ThrottlingException' })));
        const pending = identity.run({ owner: 'alice', operation: 'job-err' }, () => awsBedrock.callForJson({ ...request, tier: 'sim' }));
        await vi.runAllTimersAsync();
        const throttled = await pending;
        expect(throttled).toMatchObject({ ok: false, kind: 'throttled' });
        expect(settlements).toEqual([0]);
      } finally {
        vi.useRealTimers();
      }

      // 2. Response with missing usage -> must settle to 0 (zero leak!)
      awsBedrock.setSendForTests(vi.fn().mockResolvedValue({
        output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'give_greeting', input: { greeting: 'Hi' } as never } }] } },
        stopReason: 'tool_use',
        $metadata: {},
      }));
      const noUsage = await identity.run({ owner: 'alice', operation: 'job-err' }, () => awsBedrock.callForJson(request));
      expect(noUsage.ok).toBe(true);
      expect(settlements).toEqual([0, 0]);

      // 3. Settlement error is caught and logged by its name alone, never its message or DynamoDB details, without
      // masking the underlying Bedrock result
      const settleError = Object.assign(new Error('Transaction cancelled for USER#aminah@example.com'), {
        name: 'TransactionCanceledException', CancellationReasons: [{ Code: 'ConditionalCheckFailed', Item: { pk: 'USER#aminah' } }],
      });
      reserveSpend.mockResolvedValueOnce({
        ok: true as const,
        data: vi.fn(async () => { throw settleError; }),
      });
      awsBedrock.setSendForTests(vi.fn().mockResolvedValue(reply({ greeting: 'Still OK' })));
      const resilient = await identity.run({ owner: 'alice', operation: 'job-err' }, () => awsBedrock.callForJson(request));
      expect(resilient).toMatchObject({ ok: true, data: { data: { greeting: 'Still OK' } } });
      const settleLine = logged.mock.calls.find((call: unknown[]) => String(call[0]).includes('Failed to settle'));
      expect(settleLine).toEqual([expect.stringMatching(/^\[civic-zero\] Failed to settle reserved AI spend \(\d+ micros\):$/), { name: 'TransactionCanceledException' }]);
      expect(JSON.stringify(logged.mock.calls)).not.toMatch(/aminah|Transaction cancelled|ConditionalCheckFailed/);
    } finally {
      vi.doUnmock('./cloudSpend.js');
      vi.unstubAllEnvs();
      vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
      vi.resetModules();
    }
  });

  it('keeps a simulated 50-page Bahasa Melayu policy well under $1.00 actual and peak reserved spend in AWS mode', async () => {
    vi.resetModules();
    vi.stubEnv('CIVIC_AUTH_MODE', 'cognito');
    vi.stubEnv('CIVIC_STORAGE', 'aws');
    vi.stubEnv('CIVIC_TABLE', 'state');
    vi.stubEnv('CIVIC_DATA_BUCKET', 'bucket');
    vi.stubEnv('COGNITO_USER_POOL_ID', 'ap-southeast-5_test');
    vi.stubEnv('COGNITO_CLIENT_ID', 'client');
    vi.stubEnv('COGNITO_DOMAIN', 'https://test.invalid');
    vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '2');
    vi.stubEnv('CIVIC_USER_LIMIT_USD', '1');

    const { TransactionCanceledException } = await import('@aws-sdk/client-dynamodb');
    const { TransactWriteCommand } = await import('@aws-sdk/lib-dynamodb');

    try {
      const awsStorage = await import('./awsStorage.js');
      const awsBedrock = await import('./bedrockService.js');
      const { identity } = await import('./identity.js');

      // Stateful DynamoDB spend ledger enforcing exact atomic room checks across GLOBAL, USER, and RUN caps.
      const balances = new Map<string, number>();
      const seenTokens = new Set<string>();
      let peakRunMicros = 0;

      vi.spyOn(awsStorage.db, 'send').mockImplementation(async (cmd) => {
        if (!(cmd instanceof TransactWriteCommand)) return {};
        const token = cmd.input.ClientRequestToken;
        if (token && seenTokens.has(token)) return {};
        const items = cmd.input.TransactItems ?? [];
        for (const item of items) {
          const update = item.Update;
          if (!update?.Key) continue;
          const k = `${update.Key.pk}|${update.Key.sk}`;
          const current = balances.get(k) ?? 0;
          const room = update.ExpressionAttributeValues?.[':room'] as number | undefined;
          if (room !== undefined && current > room) {
            throw new TransactionCanceledException({
              $metadata: {},
              message: 'Budget cap reached',
              CancellationReasons: [{ Code: 'ConditionalCheckFailed' }],
            });
          }
        }
        for (const item of items) {
          const update = item.Update;
          if (!update?.Key) continue;
          const k = `${update.Key.pk}|${update.Key.sk}`;
          const delta = (update.ExpressionAttributeValues?.[':amount'] ?? update.ExpressionAttributeValues?.[':delta'] ?? 0) as number;
          const next = (balances.get(k) ?? 0) + delta;
          balances.set(k, next);
          if (String(update.Key.sk).startsWith('SPEND#')) {
            peakRunMicros = Math.max(peakRunMicros, next);
          }
        }
        if (token) seenTokens.add(token);
        return {};
      });

      const bigClausePrompt = 'Fasal kelayakan isi rumah berpendapatan bawah RM5,000 sebulan di Sarawak. '.repeat(170); // ~12.4 KB (~3100 tokens)
      const cachedContext = 'Polisi: Garis Panduan Bantuan SKAS 2026\nTafsiran: Isi rumah bermaksud ahli keluarga yang tinggal bersama. '.repeat(50);

      let callIndex = 0;
      awsBedrock.setSendForTests(vi.fn(async (input) => {
        const idx = callIndex++;
        // Call 0: Section relevance pre-filter (Haiku 4.5, ~2300 in, ~150 out)
        if (idx === 0) {
          return reply({ greeting: 'filtered' }, 'tool_use', { inputTokens: 2300, outputTokens: 150, totalTokens: 2450 });
        }
        // Calls 1-2: 2 Haiku vision PDF batches (4 pages each, 7000 in, 2000 out)
        if (idx === 1 || idx === 2) {
          return reply({ greeting: `vision-${idx}` }, 'tool_use', { inputTokens: 7000, outputTokens: 2000, totalTokens: 9000 });
        }
        // Calls 3-6: Simulated throttled call exhausting all 3 retries (must refund 100%, 0 leak!)
        if (idx >= 3 && idx <= 6) {
          throw Object.assign(new Error('rate limit'), { name: 'ThrottlingException' });
        }
        // Call 7: Chunk 1 (cache write 3500, regular 3000, output 1800)
        if (idx === 7) {
          return reply({ greeting: 'chunk-1' }, 'tool_use', {
            inputTokens: 3000,
            cacheWriteInputTokens: 3500,
            cacheReadInputTokens: 0,
            outputTokens: 1800,
            totalTokens: 8300,
          });
        }
        // Calls 8-11: Chunks 2-5 (cache read 3500, regular 3000, output 1800)
        expect(input.modelId).toBe(config.models.fast);
        return reply({ greeting: `chunk-${idx - 6}` }, 'tool_use', {
          inputTokens: 3000,
          cacheWriteInputTokens: 0,
          cacheReadInputTokens: 3500,
          outputTokens: 1800,
          totalTokens: 8300,
        });
      }));

      await identity.run({ owner: 'alice', operation: 'job-50p' }, async () => {
        // 1. Section relevance filter (Haiku 4.5, maxTokens 1500)
        const filterRes = await awsBedrock.callForJson({
          ...request,
          purpose: 'section relevance filter',
          tier: 'fast',
          maxTokens: 1500,
          prompt: 'Section index '.repeat(300),
        });
        expect(filterRes.ok).toBe(true);

        // 2. Two Haiku vision batches (4 pages each)
        const visionBytes = new Uint8Array(2 * 1024 * 1024).fill(1);
        for (let b = 0; b < 2; b += 1) {
          const visionRes = await awsBedrock.callForJson({
            ...request,
            purpose: 'pdf vision extraction',
            tier: 'fast',
            maxTokens: 6000,
            document: { name: `batch-${b + 1}.pdf`, format: 'pdf', bytes: visionBytes, pageCount: 4 },
          });
          expect(visionRes.ok).toBe(true);
        }

        // 3. One throttled chunk failure exhausting retries (must refund 100%), on the sim tier, which has no backup model
        vi.useFakeTimers();
        let throttledRes;
        try {
          const pending = awsBedrock.callForJson({
            ...request,
            purpose: 'policy reading',
            tier: 'sim',
            maxTokens: 4500,
            cacheSystem: true,
            cachedContext,
            prompt: bigClausePrompt,
          });
          await vi.runAllTimersAsync();
          throttledRes = await pending;
        } finally {
          vi.useRealTimers();
        }
        expect(throttledRes).toMatchObject({ ok: false, kind: 'throttled' });

        // 4. Five concurrent/pooled Haiku 4.5 cached clause-reading chunks
        const chunkResults = await Promise.all(
          Array.from({ length: 5 }, (_, i) =>
            awsBedrock.callForJson({
              ...request,
              purpose: `policy reading chunk ${i + 1}`,
              tier: 'fast',
              maxTokens: 4500,
              cacheSystem: true,
              cachedContext,
              prompt: bigClausePrompt,
            }),
          ),
        );
        expect(chunkResults.every((r) => r.ok)).toBe(true);
      });

      const finalRunUsd = (balances.get('USER#alice|SPEND#job-50p') ?? 0) / 1e6;
      const finalUserUsd = (balances.get('USER#alice|SPEND') ?? 0) / 1e6;
      const finalGlobalUsd = (balances.get('GLOBAL|SPEND') ?? 0) / 1e6;
      const peakRunUsd = peakRunMicros / 1e6;

      // Exact expected actual spend:
      // Filter: 2300*$1 + 150*$5 = $0.00305
      // Vision (x2): 2 * (7000*$1 + 2000*$5) = $0.03400
      // Chunk 1: 3000*$1 + 3500*$1.25 + 1800*$5 = $0.016375
      // Chunks 2-5: 4 * (3000*$1 + 3500*$0.1 + 1800*$5) = $0.049400
      // Total actual = $0.102825 (~$0.103), zero leak from throttled call!
      expect(finalRunUsd).toBeCloseTo(0.102825, 4);
      expect(finalUserUsd).toBeCloseTo(finalRunUsd, 6);
      expect(finalGlobalUsd).toBeCloseTo(finalRunUsd, 6);
      expect(finalRunUsd).toBeLessThan(0.25);
      // Peak reservation (even with 3 concurrent chunks in flight) stays far under the $1.00 run cap!
      expect(peakRunUsd).toBeLessThan(0.25);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
      vi.resetModules();
    }
  });
});

describe('the app-wide AI budget', () => {
  const USED_UP = 'The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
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
    expect(await callForJson({ ...request, onSpend })).toMatchObject({ ok: false, kind: 'max_tokens' });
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
    vi.useFakeTimers();
    try {
      setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' })));
      const pending = callForJson(request);
      await vi.runAllTimersAsync();
      expect(await pending).toMatchObject({ ok: false, kind: 'throttled' });
      expect(recordSpend).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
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
    const failed = Object.assign(new Error('denied'), { name: 'AccessDeniedException' });
    const held = heldSend(async (n) => { if (n < config.aiConcurrency) throw failed; return reply({ greeting: 'Hello' }); });
    setSendForTests(held.send);
    // The sim tier has no backup model, so a throttled call fails instead of switching.
    const calls = Array.from({ length: config.aiConcurrency + 2 }, () => callForJson({ ...request, tier: 'sim' }));
    await held.drain(config.aiConcurrency + 2);
    const results = await Promise.all(calls);
    expect(results.filter((r) => !r.ok)).toHaveLength(config.aiConcurrency);
    expect(results.filter((r) => r.ok)).toHaveLength(2);
    expect(held.counts.most).toBeLessThanOrEqual(config.aiConcurrency);
  });
});

describe('callForJson backup model', () => {
  const throttled = () => Object.assign(new Error('slow down'), { name: 'ThrottlingException' });
  const backupOf = (tier: 'reading' | 'fast') => config.backups[tier]!;
  let logged: ReturnType<typeof vi.spyOn>;
  let warned: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { setSendForTests(); vi.useRealTimers(); logged.mockRestore(); warned.mockRestore(); });

  it('sends the request to the tier backup when the main model is throttled, and prices it at the backup price', async () => {
    const send = vi.fn().mockRejectedValueOnce(throttled()).mockResolvedValueOnce(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    const r = await callForJson(request);
    if (!r.ok) throw new Error(r.error);
    expect(send).toHaveBeenCalledTimes(2);
    expect((send.mock.calls[0]?.[0] as ConverseCommandInput).modelId).toBe(config.models.fast);
    expect((send.mock.calls[1]?.[0] as ConverseCommandInput).modelId).toBe(backupOf('fast').modelId);
    const price = backupOf('fast').price;
    expect(r.data.call).toMatchObject({ modelId: backupOf('fast').modelId, backup: true });
    expect(r.data.call.costUsd).toBeCloseTo((1000 / 1e6) * price.in + (200 / 1e6) * price.out, 10);
  });

  it('also switches when the main model is refused or times out', async () => {
    for (const name of ['AccessDeniedException', 'ModelTimeoutException']) {
      const send = vi.fn().mockRejectedValueOnce(Object.assign(new Error('no'), { name })).mockResolvedValueOnce(reply({ greeting: 'Hi' }));
      setSendForTests(send);
      expect(await callForJson(request)).toMatchObject({ ok: true, data: { call: { backup: true } } });
      expect(send).toHaveBeenCalledTimes(2);
    }
  });

  it('sends a thinking backup no cache points and a raised output limit', async () => {
    const send = vi.fn().mockRejectedValueOnce(throttled()).mockResolvedValueOnce(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    await callForJson({ ...request, tier: 'reading', cacheSystem: true, cachedContext: 'Definitions.' });
    const main = send.mock.calls[0]?.[0] as ConverseCommandInput;
    const backup = send.mock.calls[1]?.[0] as ConverseCommandInput;
    expect(JSON.stringify(main)).toContain('cachePoint');
    expect(backup.modelId).toBe(backupOf('reading').modelId);
    expect(JSON.stringify(backup)).not.toContain('cachePoint');
    expect(backup.inferenceConfig?.maxTokens).toBe(config.minOutputTokens[backupOf('reading').modelId]);
  });

  it('never sends a request that turned backups off to the backup: it retries the main model, even during the cooldown', async () => {
    vi.useFakeTimers();
    const send = vi.fn().mockRejectedValueOnce(throttled()).mockResolvedValueOnce(reply({ greeting: 'From backup' }))
      .mockRejectedValue(throttled());
    setSendForTests(send);
    await callForJson(request); // the fast model is now cooling down
    const pending = callForJson({ ...request, allowBackup: false });
    await vi.runAllTimersAsync();
    expect(await pending).toMatchObject({ ok: false, kind: 'throttled' });
    const models = send.mock.calls.slice(2).map(([input]) => (input as ConverseCommandInput).modelId);
    expect(models).toEqual([config.models.fast, config.models.fast, config.models.fast, config.models.fast]);
  });

  it('keeps using the backup during the cooldown, then tries the main model again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const send = vi.fn().mockRejectedValueOnce(throttled()).mockResolvedValue(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    await callForJson(request);
    await callForJson(request);
    expect((send.mock.calls[2]?.[0] as ConverseCommandInput).modelId).toBe(backupOf('fast').modelId);
    vi.setSystemTime(Date.now() + config.backupCooldownMs + 1);
    await callForJson(request);
    expect((send.mock.calls[3]?.[0] as ConverseCommandInput).modelId).toBe(config.models.fast);
  });

  it('does not switch for a malformed or cut-off answer', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 42 }));
    setSendForTests(send);
    expect(await callForJson(request)).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(send.mock.calls.map((c) => (c[0] as ConverseCommandInput).modelId)).toEqual([config.models.fast, config.models.fast]);
    send.mockReset().mockResolvedValue(reply({ greeting: 'Hel' }, 'max_tokens'));
    expect(await callForJson(request)).toMatchObject({ ok: false, kind: 'max_tokens' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('has no backup for the simulation tier, and fails when the backup is down too', async () => {
    vi.useFakeTimers();
    const send = vi.fn().mockRejectedValue(throttled());
    setSendForTests(send);
    const sim = callForJson({ ...request, tier: 'sim' });
    await vi.runAllTimersAsync();
    expect(await sim).toMatchObject({ ok: false, kind: 'throttled' });
    expect(send.mock.calls.every((c) => (c[0] as ConverseCommandInput).modelId === config.models.sim)).toBe(true);
    send.mockClear();
    const fast = callForJson(request);
    await vi.runAllTimersAsync();
    expect(await fast).toMatchObject({ ok: false, kind: 'throttled' });
    expect((send.mock.calls.at(-1)?.[0] as ConverseCommandInput).modelId).toBe(config.backups.fast?.modelId);
  });
});

describe('retry backoff and total time limit', () => {
  // The sim tier has no backup model, so its requests retry; a tier with a backup switches instead (tested below).
  const noBackup = { ...request, tier: 'sim' as const };
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.useFakeTimers();
    logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    setSendForTests();
    logged.mockRestore();
    vi.useRealTimers();
  });

  it('retries throttling and service-unavailable errors after 1, 2 and 4 s and succeeds when Bedrock recovers', async () => {
    const attemptTimes: number[] = [];
    const send = vi.fn(async () => {
      attemptTimes.push(Date.now());
      if (attemptTimes.length === 1) throw Object.assign(new Error('rate limit'), { name: 'ThrottlingException' });
      if (attemptTimes.length === 2) throw Object.assign(new Error('unavailable'), { name: 'ServiceUnavailableException' });
      if (attemptTimes.length === 3) throw Object.assign(new Error('rate limit'), { name: 'ThrottlingException' });
      return reply({ greeting: 'Recovered' });
    });
    setSendForTests(send);

    const start = Date.now();
    const pending = callForJson(noBackup);
    await vi.runAllTimersAsync();
    const res = await pending;

    expect(res).toMatchObject({ ok: true, data: { data: { greeting: 'Recovered' } } });
    expect(send).toHaveBeenCalledTimes(4);
    expect(attemptTimes.map((t) => t - start)).toEqual([0, 1_000, 3_000, 7_000]);
    expect(recordSpend).toHaveBeenCalledTimes(1);
  });

  it('stops after 3 retries (4 attempts total) when throttling persists', async () => {
    const attemptTimes: number[] = [];
    const send = vi.fn(async () => {
      attemptTimes.push(Date.now());
      throw Object.assign(new Error('still busy'), { name: 'ThrottlingException' });
    });
    setSendForTests(send);

    const start = Date.now();
    const pending = callForJson(noBackup);
    await vi.runAllTimersAsync();
    const res = await pending;

    expect(res).toMatchObject({ ok: false, kind: 'throttled' });
    expect(send).toHaveBeenCalledTimes(4);
    expect(attemptTimes.map((t) => t - start)).toEqual([0, 1_000, 3_000, 7_000]);
  });

  it('never retries timeouts or non-transient errors', async () => {
    const sendTimeout = vi.fn().mockRejectedValue(Object.assign(new Error('slow model'), { name: 'ModelTimeoutException' }));
    setSendForTests(sendTimeout);
    const timeoutRes = await callForJson(noBackup);
    expect(timeoutRes).toMatchObject({ ok: false, kind: 'timeout' });
    expect(sendTimeout).toHaveBeenCalledTimes(1);

    const sendQuota = vi.fn().mockRejectedValue(Object.assign(new Error('quota'), { name: 'ServiceQuotaExceededException' }));
    setSendForTests(sendQuota);
    const quotaRes = await callForJson(noBackup);
    expect(quotaRes).toMatchObject({ ok: false, kind: 'throttled' });
    expect(sendQuota).toHaveBeenCalledTimes(1);
  });

  it('enforces a 25 s total time limit across hanging calls and slow retries when CIVIC_AI_TIMEOUT_MS=25000', async () => {
    vi.resetModules();
    vi.stubEnv('CIVIC_AI_TIMEOUT_MS', '25000');

    try {
      const apiBedrock = await import('./bedrockService.js');

      // 1. Hanging call aborts and fails with timeout at exactly 25 s without retrying.
      let receivedSignal: AbortSignal | undefined;
      const hangingSend = vi.fn((_input, options?: { abortSignal?: AbortSignal }) => {
        receivedSignal = options?.abortSignal;
        return new Promise<ConverseCommandOutput>(() => {});
      });
      apiBedrock.setSendForTests(hangingSend);

      const t0 = Date.now();
      const pendingHang = apiBedrock.callForJson(noBackup);
      await vi.advanceTimersByTimeAsync(25_000);
      const hangRes = await pendingHang;

      expect(hangRes).toMatchObject({ ok: false, kind: 'timeout' });
      expect(Date.now() - t0).toBe(25_000);
      expect(hangingSend).toHaveBeenCalledTimes(1);
      expect(receivedSignal?.aborted).toBe(true);

      // 2. Slow throttles stop retrying before exceeding 25 s total (never sleep past deadline).
      let slowAttempt = 0;
      const slowThrottleSend = vi.fn(
        () =>
          new Promise<ConverseCommandOutput>((_resolve, reject) => {
            slowAttempt += 1;
            // Attempt 1 fails at 12 s -> waits 1 s (13 s); attempt 2 fails at 10.5 s (23.5 s) -> 1.5 s left <= 2 s backoff, stops!
            const duration = slowAttempt === 1 ? 12_000 : 10_500;
            setTimeout(() => reject(Object.assign(new Error('busy'), { name: 'ThrottlingException' })), duration);
          }),
      );
      apiBedrock.setSendForTests(slowThrottleSend);

      const t1 = Date.now();
      const pendingSlow = apiBedrock.callForJson(noBackup);
      await vi.runAllTimersAsync();
      const slowRes = await pendingSlow;

      expect(slowRes).toMatchObject({ ok: false, kind: 'throttled' });
      expect(slowThrottleSend).toHaveBeenCalledTimes(2);
      expect(Date.now() - t1).toBe(23_500);
      expect(Date.now() - t1).toBeLessThanOrEqual(25_000);
    } finally {
      vi.unstubAllEnvs();
      vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
      vi.resetModules();
    }
  });

  it('keeps AWS spend reservation single-shot across throttle retries and settles exact cost on recovery', async () => {
    vi.resetModules();
    vi.stubEnv('CIVIC_AUTH_MODE', 'cognito');
    vi.stubEnv('CIVIC_STORAGE', 'aws');
    vi.stubEnv('CIVIC_TABLE', 'state');
    vi.stubEnv('CIVIC_DATA_BUCKET', 'bucket');
    vi.stubEnv('COGNITO_USER_POOL_ID', 'ap-southeast-5_test');
    vi.stubEnv('COGNITO_CLIENT_ID', 'client');
    vi.stubEnv('COGNITO_DOMAIN', 'https://test.invalid');
    vi.stubEnv('CIVIC_AI_TIMEOUT_MS', '25000');

    const settlements: number[] = [];
    const reserveSpend = vi.fn(async () => ({
      ok: true as const,
      data: vi.fn(async (actual: number) => { settlements.push(actual); }),
    }));
    vi.doMock('./cloudSpend.js', () => ({ reserveSpend }));

    try {
      const awsBedrock = await import('./bedrockService.js');
      const { identity } = await import('./identity.js');

      const send = vi.fn()
        .mockRejectedValueOnce(Object.assign(new Error('busy'), { name: 'ThrottlingException' }))
        .mockRejectedValueOnce(Object.assign(new Error('down'), { name: 'ServiceUnavailableException' }))
        .mockResolvedValueOnce(reply({ greeting: 'Recovered AWS' }));
      awsBedrock.setSendForTests(send);

      const pending = identity.run({ owner: 'alice', operation: 'job-retry' }, () => awsBedrock.callForJson(noBackup));
      await vi.runAllTimersAsync();
      const res = await pending;

      expect(res).toMatchObject({ ok: true, data: { data: { greeting: 'Recovered AWS' } } });
      expect(send).toHaveBeenCalledTimes(3);
      expect(reserveSpend).toHaveBeenCalledTimes(1);
      expect(settlements).toEqual([Math.ceil(1e6 * awsBedrock.estimateCost('sim', 1000, 200))]);
    } finally {
      vi.doUnmock('./cloudSpend.js');
      vi.unstubAllEnvs();
      vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
      vi.resetModules();
    }
  });

  it('switches a throttled main model to its backup at once, and never lets the backup outlast the time limit', async () => {
    vi.resetModules();
    vi.stubEnv('CIVIC_AI_TIMEOUT_MS', '25000');
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const apiBedrock = await import('./bedrockService.js');
      const { config: apiConfig } = await import('../config/env.js');
      const throttledThenOk = vi.fn()
        .mockRejectedValueOnce(Object.assign(new Error('busy'), { name: 'ThrottlingException' }))
        .mockResolvedValueOnce(reply({ greeting: 'From backup' }));
      apiBedrock.setSendForTests(throttledThenOk);
      const t0 = Date.now();
      const switched = await apiBedrock.callForJson(request);
      expect(switched).toMatchObject({ ok: true, data: { call: { backup: true } } });
      expect(Date.now() - t0).toBe(0);
      expect((throttledThenOk.mock.calls[1]?.[0] as ConverseCommandInput).modelId).toBe(apiConfig.backups.fast?.modelId);

      apiBedrock.setSendForTests(vi.fn(() => new Promise<ConverseCommandOutput>(() => {})));
      const t1 = Date.now();
      const pending = apiBedrock.callForJson(request);
      await vi.advanceTimersByTimeAsync(25_000);
      expect(await pending).toMatchObject({ ok: false, kind: 'timeout' });
      expect(Date.now() - t1).toBe(25_000);
    } finally {
      warned.mockRestore();
      vi.unstubAllEnvs();
      vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
      vi.resetModules();
    }
  });
});
