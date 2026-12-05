import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { callForJson, setSendForTests } from './bedrockService.js';

const GreetingSchema = z.object({ greeting: z.string() });
const request = { purpose: 'greeting', tier: 'fast' as const, system: 'Be kind.', prompt: 'Say hello.', schema: GreetingSchema, toolName: 'give_greeting', maxTokens: 300 };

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
    expect(input.modelId).toBe('global.anthropic.claude-haiku-4-5-20251001-v1:0');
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
    expect(r.data.call).toMatchObject({ purpose: 'greeting', modelId: 'global.anthropic.claude-haiku-4-5-20251001-v1:0', inputTokens: 1000, outputTokens: 200, output: { greeting: 'Hello' } });
    expect(r.data.call.costUsd).toBeCloseTo(1000 / 1e6 * 1 + 200 / 1e6 * 5, 10);
  });

  it('retries once when the tool output fails validation', async () => {
    const send = vi.fn().mockResolvedValueOnce(reply({ greeting: 42 })).mockResolvedValueOnce(reply({ greeting: 'Hello' }));
    setSendForTests(send);
    const r = await callForJson(request);
    expect(send).toHaveBeenCalledTimes(2);
    expect(r).toMatchObject({ ok: true, data: { data: { greeting: 'Hello' } } });
    const retryPrompt = promptOf(send.mock.calls[1]?.[0] as ConverseCommandInput);
    expect(retryPrompt).toContain('Say hello.');
    expect(retryPrompt).toContain('greeting');
    if (!r.ok) return;
    expect(r.data.call).toMatchObject({ inputTokens: 2000, outputTokens: 400 });
    expect(r.data.call.costUsd).toBeCloseTo(2 * (1000 / 1e6 * 1 + 200 / 1e6 * 5), 10);
  });

  it('gives up with invalid_output when the retry is also invalid', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 42 }));
    setSendForTests(send);
    expect(await callForJson(request)).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('returns invalid_output when stopReason is max_tokens', async () => {
    const send = vi.fn().mockResolvedValue(reply({ greeting: 'Hel' }, 'max_tokens'));
    setSendForTests(send);
    expect(await callForJson(request)).toEqual({ ok: false, error: 'The AI answer was cut off', kind: 'invalid_output' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('returns auth_expired when the token has expired', async () => {
    setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('expired'), { name: 'ExpiredTokenException' })));
    expect(await callForJson(request)).toMatchObject({ ok: false, kind: 'auth_expired' });
  });

  it('returns throttled when Bedrock still throttles after the SDK retries', async () => {
    setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' })));
    expect(await callForJson(request)).toMatchObject({ ok: false, kind: 'throttled' });
  });
});
