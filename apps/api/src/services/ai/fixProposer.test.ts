import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { fixtureModel, type Issue } from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config/env.js';
import { setSendForTests } from '../bedrockService.js';
import { proposeFix } from './fixProposer.js';

/** Builds a Converse reply whose only content is one tool call with the given input. */
function reply(input: unknown): ConverseCommandOutput {
  return {
    output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'tool', input: input as never } }] } },
    stopReason: 'tool_use', usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 }, metrics: { latencyMs: 5 }, $metadata: {},
  };
}

/** Reads the system and user prompt text out of a Converse input. */
function promptsOf(input: ConverseCommandInput): { system: string; prompt: string } {
  return { system: input.system?.[0]?.text ?? '', prompt: input.messages?.[0]?.content?.[0]?.text ?? '' };
}

const model = fixtureModel(['app']);
const issue: Issue = {
  id: 'CZ-001', key: '10:step:acknowledge:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
  title: 'No way to complete acknowledge without the app', clauseId: '10', witnessIds: ['CZ-ROW-0002', 'CZ-ROW-0003'],
  firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }],
};
const FIX = {
  clauseId: '10', newText: '  The recipient must acknowledge the claim once in the app or at an authorised counter.  ',
  expectedEffect: 'People who cannot use the app can acknowledge at a counter.', tradeoff: 'Counters need staff.',
  suggestedIntents: ['add_route'],
};

describe('proposeFix', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); vi.restoreAllMocks(); });

  it('asks the reasoning model with 1500 max tokens and trims the new wording', async () => {
    const send = vi.fn().mockResolvedValue(reply(FIX));
    setSendForTests(send);
    const r = await proposeFix({ issue, model });
    expect(r).toMatchObject({ ok: true, data: { data: { ...FIX, newText: FIX.newText.trim() }, call: { purpose: 'fix proposal' } } });
    const sent = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(sent.modelId).toBe(config.models.reasoning);
    expect(sent.inferenceConfig).toEqual({ maxTokens: 1500 });
    expect(JSON.stringify(sent.toolConfig?.tools?.[0]?.toolSpec?.inputSchema?.json)).toContain('"enum":["add_route","change_eligibility","clarify_wording"]');
  });

  it('sends the issue, the policy and the witness count, never witness ids', async () => {
    const send = vi.fn().mockResolvedValue(reply(FIX));
    setSendForTests(send);
    await proposeFix({ issue, model });
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/never decide/i);
    for (const text of [issue.title, 'Kind: no_route', 'found in clause 10', 'Test citizens affected: 2', model.clauses[0]?.text ?? '-',
      model.clauses[1]?.text ?? '-', '"stepName":"acknowledge"']) {
      expect(prompt).toContain(text);
    }
    expect(prompt).not.toContain('CZ-ROW');
  });

  it('refuses a clause the policy does not have, and still reports the billed call', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ ...FIX, clauseId: '99' })));
    const onSpend = vi.fn();
    const r = await proposeFix({ issue, model }, onSpend);
    expect(r).toEqual({ ok: false, error: "The AI suggested a change to a clause this policy doesn't have. Please try again.", kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(1);
    expect(onSpend.mock.calls[0]?.[0]).toMatchObject({ purpose: 'fix proposal', inputTokens: 1000, output: { failed: 'invalid_output' } });
  });

  it('refuses empty wording, and still reports the billed call', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ ...FIX, newText: '   ' })));
    const onSpend = vi.fn();
    const r = await proposeFix({ issue, model }, onSpend);
    expect(r).toEqual({ ok: false, error: "The AI didn't suggest any new wording. Please try again.", kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(1);
  });

  it('fails with the error kind when the call fails', async () => {
    vi.useFakeTimers();
    try {
      setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' })));
      const pending = proposeFix({ issue, model });
      await vi.runAllTimersAsync();
      expect(await pending).toMatchObject({ ok: false, kind: 'throttled' });
    } finally {
      vi.useRealTimers();
    }
  });
});
