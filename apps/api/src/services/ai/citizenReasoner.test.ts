import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { fixtureCitizens, fixtureModel, runJourney, type Citizen, type PolicyModel } from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config/env.js';
import { setSendForTests } from '../bedrockService.js';
import { judgeUnknown } from './citizenReasoner.js';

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

/** The Appendix A model, but clause 10 doesn't say whether someone else may acknowledge for the recipient. */
function proxyUnclearModel(): PolicyModel {
  const model = fixtureModel(['app']);
  return { ...model, rules: model.rules.map((rule) => (rule.kind === 'step' ? { ...rule, proxyAllowed: 'unknown' as const } : rule)) };
}

/** Bob from Appendix A as a private row: RM3,900, can't use the app, and now with someone who can help. */
function rowCitizen(): Citizen {
  const bob = fixtureCitizens()[1] as Citizen;
  const facts = bob.facts.map((fact) => (fact.key === 'hasHelper' ? { ...fact, value: true } : { ...fact, source: 'data' as const }));
  return { ...bob, id: 'CZ-ROW-0042', story: 'From your list, row 42.', facts, origin: 'private_row' };
}

const model = proxyUnclearModel();
const citizen = rowCitizen();
const journey = runJourney(model, 1, citizen);
const ANSWER = { assessment: 'likely_route', reasoning: 'Clause 10 most likely lets a family member help.', clauseIds: ['10', '99'] };

describe('judgeUnknown', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); vi.restoreAllMocks(); });

  it('is given a journey the policy leaves unclear', () => {
    expect(journey).toMatchObject({ outcome: 'unknown', unknownCause: { kind: 'policy_unclear', clauseId: '10' } });
  });

  it('asks the fast model with 800 max tokens and keeps only clause ids the policy has', async () => {
    const send = vi.fn().mockResolvedValue(reply(ANSWER));
    setSendForTests(send);
    const r = await judgeUnknown({ model, citizen, journey });
    expect(r).toMatchObject({ ok: true, data: { data: { assessment: 'likely_route', reasoning: ANSWER.reasoning, clauseIds: ['10'] } } });
    const sent = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(sent.modelId).toBe(config.models.fast);
    expect(sent.inferenceConfig).toEqual({ maxTokens: 800 });
  });

  it('describes the citizen by levels, labels and journey steps, never raw facts, names or row numbers', async () => {
    const send = vi.fn().mockResolvedValue(reply(ANSWER));
    setSendForTests(send);
    await judgeUnknown({ model, citizen, journey });
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/never decide/i);
    for (const text of ['incomeBand: below', 'appAccess: not_usable', 'hasHelper: true', "Can't use the app", 'Has someone who can help',
      'How to acknowledge (clause 10): unknown', "doesn't say if a helper may acknowledge", model.clauses[1]?.text ?? '-']) {
      expect(prompt).toContain(text);
    }
    for (const secret of ['3900', '3,900', 'Bob', 'row 42', 'CZ-ROW', '0042', 'fisherman']) expect(`${system}\n${prompt}`).not.toContain(secret);
  });

  it('fails with the error kind when the fast model stays down, retrying it and never asking the weaker backup model', async () => {
    vi.useFakeTimers();
    try {
      const send = vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' }));
      setSendForTests(send);
      const pending = judgeUnknown({ model, citizen, journey });
      await vi.runAllTimersAsync();
      expect(await pending).toMatchObject({ ok: false, kind: 'throttled' });
      // The first try and 3 retries, all on the fast model.
      expect(send.mock.calls.map(([input]) => (input as ConverseCommandInput).modelId)).toEqual(Array(4).fill(config.models.fast));
      expect(config.backups.fast?.modelId).not.toBe(config.models.fast);
    } finally {
      vi.useRealTimers();
    }
  });
});
