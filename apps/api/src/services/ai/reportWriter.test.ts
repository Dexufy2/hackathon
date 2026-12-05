import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config/env.js';
import { setSendForTests } from '../bedrockService.js';
import { writeReport, type ReportFacts } from './reportWriter.js';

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

const facts: ReportFacts = {
  versions: [{ number: 1, confirmed: true, changes: [], clausesChanged: [] }],
  evidence: { version: 1, citizensTested: 7, outcomes: { 'Can claim': 2, Blocked: 2, 'Not covered by this policy': 2, Unknown: 1 } },
  coverage: { situations: 12, tested: 9, notTested: 1, couldNotMeasure: 2 },
  clausesNotTested: ['Clause 12 has no rule a computer can check.'],
  issues: [{ id: 'CZ-001', title: 'No way to complete acknowledge without the app', clauseId: '10', severity: 'Critical', status: 'Open', peopleAffected: 2 }],
  retests: [],
  dataSources: ['DOSM table hies_state_percentile (2024)'],
  approvals: ['Confirmed the reading of version 1'],
  limits: ['Every test citizen is synthetic and has a made-up name.'],
};
const TEXT = { summary: '  Clause 10 blocks 2 people.  ', recommendations: ['  Add a counter route to clause 10.  ', ' '] };

describe('writeReport', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); vi.restoreAllMocks(); });

  it('asks the reasoning model with 2000 max tokens and trims the text', async () => {
    const send = vi.fn().mockResolvedValue(reply(TEXT));
    setSendForTests(send);
    const r = await writeReport(facts);
    expect(r).toMatchObject({
      ok: true, data: { data: { summary: 'Clause 10 blocks 2 people.', recommendations: ['Add a counter route to clause 10.'] }, call: { purpose: 'impact report' } },
    });
    const sent = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(sent.modelId).toBe(config.models.reasoning);
    expect(sent.inferenceConfig).toEqual({ maxTokens: 2000 });
  });

  it('sends the facts as JSON and says the AI never decides an outcome', async () => {
    const send = vi.fn().mockResolvedValue(reply(TEXT));
    setSendForTests(send);
    await writeReport(facts);
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/never decide/i);
    expect(system).toMatch(/never invent a number/i);
    expect(prompt).toContain(JSON.stringify(facts, null, 2));
  });

  it('refuses an empty summary, and still reports the billed call', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ summary: '  ', recommendations: ['Do something.'] })));
    const onSpend = vi.fn();
    const r = await writeReport(facts, onSpend);
    expect(r).toEqual({ ok: false, error: "The AI didn't write a summary. Please try again.", kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(1);
    expect(onSpend.mock.calls[0]?.[0]).toMatchObject({ purpose: 'impact report', inputTokens: 1000, output: { failed: 'invalid_output' } });
  });

  it('accepts only numbers found in the facts, ids and clause numbers included', async () => {
    const text = { summary: 'Clause 10 blocks 2 of 7 citizens; CZ-001 is open.', recommendations: ['Reach the 1 situation not tested.'] };
    setSendForTests(vi.fn().mockResolvedValue(reply(text)));
    expect(await writeReport(facts)).toMatchObject({ ok: true, data: { data: text } });
  });

  it('asks again when the AI writes a number that is not in the facts, naming it', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(reply({ summary: 'About 40% of 4,670 households are blocked.', recommendations: [] }))
      .mockResolvedValueOnce(reply(TEXT));
    setSendForTests(send);
    const r = await writeReport(facts);
    expect(r).toMatchObject({ ok: true, data: { data: { summary: 'Clause 10 blocks 2 people.' }, call: { inputTokens: 2000 } } });
    const { prompt } = promptsOf(send.mock.calls[1]?.[0] as ConverseCommandInput);
    expect(prompt).toContain('These numbers are not in the facts: 40, 4, 670.');
  });

  it('refuses a foreign number twice, and still reports both billed attempts', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ summary: 'Clause 10 blocks 2 people.', recommendations: ['Check the 99 others.'] })));
    const onSpend = vi.fn();
    const r = await writeReport(facts, onSpend);
    expect(r).toEqual({ ok: false, error: 'The AI answer did not match the expected format.', kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(2);
  });

  it('fails with the error kind when the call fails', async () => {
    setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' })));
    expect(await writeReport(facts)).toMatchObject({ ok: false, kind: 'throttled' });
  });
});
