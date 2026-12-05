import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { buildFactorCatalogue, fixtureModel, type Issue, type Situation } from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config/env.js';
import { setSendForTests } from '../bedrockService.js';
import { proposeEdgeCases, type ArchitectInput } from './testArchitect.js';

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

/** Makes one proposed citizen at the given levels. */
function proposal(n: number, levels: Record<string, string> = { incomeBand: 'below', appAccess: 'not_usable', counterReachable: 'false' }) {
  return { name: `Test person ${n}`, story: 'Lives far from town. Cannot use a phone.', levels };
}

const model = fixtureModel(['app']);
const factors = buildFactorCatalogue(model, ['SWK']);
const uncovered: Situation[] = [{ a: { factor: 'incomeBand', level: 'at' }, b: { factor: 'counterReachable', level: 'false' } }];
const issue: Issue = {
  id: 'CZ-001', key: '10:step:acknowledge:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
  title: 'No way to complete acknowledge without the app', clauseId: '10', witnessIds: ['CZ-SWK-0002', 'CZ-SWK-0003'],
  firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }],
};
const input: ArchitectInput = { model, factors, uncovered, issues: [issue], existing: ['2 × incomeBand below, appAccess usable, counterReachable true'] };

describe('proposeEdgeCases', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); vi.restoreAllMocks(); });

  it('asks the reasoning model with 5000 max tokens for levels limited to each factor', async () => {
    const send = vi.fn().mockResolvedValue(reply({ citizens: [proposal(1)] }));
    setSendForTests(send);
    const r = await proposeEdgeCases(input);
    expect(r).toMatchObject({ ok: true, data: { data: { citizens: [proposal(1)] } } });
    const sent = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(sent.modelId).toBe(config.models.reasoning);
    expect(sent.inferenceConfig).toEqual({ maxTokens: 5000 });
    const schema = JSON.stringify(sent.toolConfig?.tools?.[0]?.toolSpec?.inputSchema?.json);
    expect(schema).toContain('"enum":["below","at","above"]');
    expect(schema).toContain('"enum":["usable","not_usable","unknown"]');
    expect(schema).toContain('"enum":["true","false"]');
  });

  it('asks for uncovered situations first, then unusual but realistic stories', async () => {
    const send = vi.fn().mockResolvedValue(reply({ citizens: [] }));
    setSendForTests(send);
    await proposeEdgeCases(input);
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/at most 12/i);
    for (const story of ['bedridden', 'caregiver', 'longhouse', 'widowed']) expect(system).toContain(story);
    expect(system).toMatch(/story never gives an amount, an age or a date/i);
    expect(prompt).toContain('incomeBand at with counterReachable false');
    expect(prompt).toContain('No way to complete acknowledge without the app');
    expect(prompt).toContain('2 citizens');
    expect(prompt).toContain('2 × incomeBand below, appAccess usable, counterReachable true');
    expect(prompt).toContain(model.clauses[1]?.text);
    expect(prompt).not.toContain('CZ-SWK-0002');
  });

  it('refuses a level outside the factor and retries with the problem', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(reply({ citizens: [proposal(1, { incomeBand: 'rich', appAccess: 'usable', counterReachable: 'true' })] }))
      .mockResolvedValueOnce(reply({ citizens: [proposal(2)] }));
    setSendForTests(send);
    const r = await proposeEdgeCases(input);
    expect(send).toHaveBeenCalledTimes(2);
    expect(r).toMatchObject({ ok: true, data: { data: { citizens: [proposal(2)] } } });
  });

  it('keeps only the first 12 citizens and drops any source the AI adds', async () => {
    const many = Array.from({ length: 14 }, (_, n) => ({ ...proposal(n), source: 'data', facts: [{ key: 'householdIncome', value: 100, source: 'data' }] }));
    setSendForTests(vi.fn().mockResolvedValue(reply({ citizens: many })));
    const r = await proposeEdgeCases(input);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.data.citizens).toHaveLength(12);
    expect(r.data.data.citizens[0]).toEqual(proposal(0));
    expect(JSON.stringify(r.data.data.citizens)).not.toContain('data');
  });

  it('reports a failed but billed attempt through onSpend', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ citizens: 'none' })));
    const onSpend = vi.fn();
    expect(await proposeEdgeCases(input, onSpend)).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(2);
  });
});
