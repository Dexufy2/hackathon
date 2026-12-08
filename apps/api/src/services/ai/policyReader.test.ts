import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { fixtureModel, type Clause, type PolicyRule, type Question } from '@civic/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config/env.js';
import { setSendForTests } from '../bedrockService.js';
import { proposeFix } from './fixProposer.js';
import { applyAnswers, readClauses, rereadClauses } from './policyReader.js';
import { writeReport } from './reportWriter.js';
import { proposeEdgeCases } from './testArchitect.js';

/** Builds a Converse reply whose only content is one tool call with the given input. */
function reply(input: unknown): ConverseCommandOutput {
  return {
    output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'tool', input: input as never } }] } },
    stopReason: 'tool_use', usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 }, metrics: { latencyMs: 5 }, $metadata: {},
  };
}

/** Reads the system text and combined user content text out of a Converse input. */
function promptsOf(input: ConverseCommandInput): { system: string; prompt: string } {
  const system = (input.system ?? [])
    .filter((b) => 'text' in b && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n');
  const prompt = (input.messages?.[0]?.content ?? [])
    .filter((b) => 'text' in b && typeof b.text === 'string')
    .map((b) => b.text)
    .join('\n\n');
  return { system, prompt };
}

const CHUNK: Clause[] = [
  { id: '4', page: 1, text: 'Category 1 Household: monthly gross income RM5,000 or below; amount RM1,100.' },
  { id: '7', page: 1, text: 'No new applications or appeals are opened for SKAS 2026.' },
];
const DEFINITIONS: Clause[] = [{ id: '1', page: 1, text: '1. Interpretation: household means people living together.' }];

describe('readClauses', () => {
  afterEach(() => { setSendForTests(); });

  it('asks the fast Haiku 4.5 model with 8192 max tokens, prompt caching on system/tools/definitions, and bilingual rules', async () => {
    const send = vi.fn().mockResolvedValue(reply({ readings: [], rules: [], questions: [] }));
    setSendForTests(send);
    const r = await readClauses(CHUNK, { title: 'SKAS 2026', definitions: DEFINITIONS });
    expect(r).toMatchObject({ ok: true, data: { data: { readings: [], rules: [], questions: [] } } });
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.modelId).toBe(config.models.reading);
    expect(input.inferenceConfig).toEqual({ maxTokens: 8192 });

    // Verify Bedrock prompt caching cachePoints on system, tool schema, and static context prefix
    expect(input.system?.[1]).toEqual({ cachePoint: { type: 'default' } });
    expect(input.toolConfig?.tools?.[1]).toEqual({ cachePoint: { type: 'default' } });
    expect(input.messages?.[0]?.content).toHaveLength(3);
    expect(input.messages?.[0]?.content?.[0]?.text).toContain('SKAS 2026');
    expect(input.messages?.[0]?.content?.[0]?.text).toContain('household means people living together');
    expect(input.messages?.[0]?.content?.[1]).toEqual({ cachePoint: { type: 'default' } });
    expect(input.messages?.[0]?.content?.[2]?.text).toContain('Clause 4');
    expect(input.messages?.[0]?.content?.[2]?.text).toContain('RM5,000 or below');
    expect(input.messages?.[0]?.content?.[2]?.text).toContain('Clause 7');

    // Verify English-output / verbatim-original-quote language contract and hard rules
    const { system } = promptsOf(input);
    expect(system).toMatch(/every clause ID/i);
    expect(system).toMatch(/word for word/i);
    expect(system).toMatch(/never invent a clause number/i);
    expect(system).toMatch(/ask a question/i);
    expect(system).toMatch(/Bahasa Melayu/i);
    expect(system).toMatch(/plain English/i);
    expect(system).toMatch(/original language/i);
    // How to read who is covered: one rule for everyone, household types, variants and exclusions as not modelled.
    expect(system).toMatch(/ONE eligibility rule with requiredForAll true/);
    expect(system).toMatch(/must have a householdType condition/);
    expect(system).toMatch(/Never make such a variant its own category/);
    expect(system).toMatch(/always go in notModelled/);
    expect(system).toMatch(/Never ask a question the clause's own words already answer/);
    expect(system).toMatch(/Peninsular Malaysia \(Semenanjung\) is JHR KDH/);
    expect(system).toMatch(/quote one cell at a time/);
  });

  it('reports a failed but billed attempt through onSpend', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ readings: 'not a list' })));
    const onSpend = vi.fn();
    const r = await readClauses(CHUNK, { title: 'SKAS 2026', definitions: [] }, onSpend);
    expect(r).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(2);
  });
});

describe('applyAnswers', () => {
  afterEach(() => { setSendForTests(); });

  const model = fixtureModel(['app']);
  const incomeRule = model.rules.find((r) => r.clauseId === '4') as PolicyRule;
  const stepRule = model.rules.find((r) => r.clauseId === '10') as PolicyRule;
  const answered: Question[] = [
    { id: 'Q1', clauseId: '10', text: 'Can a bedridden recipient acknowledge at a counter?', answer: { kind: 'clarify', text: 'Yes, at any authorised counter too.' } },
    { id: 'Q2', clauseId: '4', text: 'Is the income limit per household?', answer: { kind: 'confirm' } },
  ];

  it('returns only the answered clauses, enables system caching, and marks changed rules as officer', async () => {
    const changedStep = { ...stepRule, channels: ['app', 'counter'] };
    const strayRule = { ...incomeRule, id: 'R99', clauseId: '99' };
    const send = vi.fn().mockResolvedValue(reply({
      rules: [changedStep, { ...incomeRule, source: 'officer' }, strayRule],
      readings: [
        { clauseId: '10', status: 'rule', plainSummary: 'Acknowledge in the app or at a counter.', quotes: [], ruleIds: ['R10'] },
        { clauseId: '99', status: 'rule', plainSummary: 'Invented.', quotes: [], ruleIds: ['R99'] },
      ],
    }));
    setSendForTests(send);
    const r = await applyAnswers(model, answered);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.data.rules.map((rule) => [rule.id, rule.source])).toEqual([['R10', 'officer'], ['R4', 'document']]);
    expect(r.data.data.readings.map((reading) => reading.clauseId)).toEqual(['10']);
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.modelId).toBe(config.models.reading);
    expect(input.inferenceConfig).toEqual({ maxTokens: 3500 });
    expect(input.system?.[1]).toEqual({ cachePoint: { type: 'default' } });
    expect(input.toolConfig?.tools?.[1]).toEqual({ cachePoint: { type: 'default' } });
    const { system, prompt } = promptsOf(input);
    expect(system).toMatch(/Bahasa Melayu/i);
    expect(system).toMatch(/plain English/i);
    expect(prompt).toContain('Yes, at any authorised counter too.');
    expect(prompt).toContain('Clause 10');
  });

  it('keeps the earlier source of a rule when a not_sure answer only sets a field to unknown, and names those fields in the prompt', async () => {
    const unsure: Question[] = [{ id: 'Q1', clauseId: '10', text: 'May someone acknowledge for a bedridden recipient?', answer: { kind: 'not_sure' } }];
    const send = vi.fn().mockResolvedValue(reply({
      rules: [{ ...stepRule, proxyAllowed: 'unknown', source: 'officer' }],
      readings: [{ clauseId: '10', status: 'rule', plainSummary: 'Acknowledge once in the app; whether someone else may is not known.', quotes: [], ruleIds: ['R10'] }],
    }));
    setSendForTests(send);
    const r = await applyAnswers(model, unsure);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.data.rules).toEqual([{ ...stepRule, proxyAllowed: 'unknown', source: 'document' }]);
    const { system } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    for (const field of ['lateOutcome', 'appealAvailable', 'proxyAllowed']) expect(system).toMatch(new RegExp(`"not_sure".*${field}`));
  });
});

describe('rereadClauses', () => {
  afterEach(() => { setSendForTests(); });

  const model = fixtureModel(['app']);
  const edited: Clause[] = [{ id: '10', page: 2, text: 'The recipient must acknowledge the SKAS claim request once at an authorised counter.' }];

  it('asks the fast Haiku 4.5 model with 8192 max tokens and prompt caching to read only the edited clauses', async () => {
    const send = vi.fn().mockResolvedValue(reply({ readings: [], rules: [], questions: [] }));
    setSendForTests(send);
    const r = await rereadClauses(model, edited);
    expect(r).toMatchObject({ ok: true, data: { data: { readings: [], rules: [], questions: [] }, call: { purpose: 'policy rereading' } } });
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.modelId).toBe(config.models.reading);
    expect(input.inferenceConfig).toEqual({ maxTokens: 8192 });
    expect(input.system?.[1]).toEqual({ cachePoint: { type: 'default' } });
    expect(input.messages?.[0]?.content?.[1]).toEqual({ cachePoint: { type: 'default' } });
    const { system, prompt } = promptsOf(input);
    expect(system).toMatch(/every clause ID/i);
    expect(system).toMatch(/word for word/i);
    expect(prompt).toContain('Answer for exactly these clause IDs: 10.');
    expect(prompt).toContain('once at an authorised counter');
    expect(prompt).toContain(model.clauses[0]?.text ?? 'clause 4');
    expect(prompt).toContain('"id":"R4"');
    // The old wording of clause 10 and its old rule are never sent: the AI reads the new wording afresh.
    expect(prompt).not.toContain('S Pay Global app');
    expect(prompt).not.toContain('"id":"R10"');
  });

  it('reports a failed but billed attempt through onSpend', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ readings: 'not a list' })));
    const onSpend = vi.fn();
    const r = await rereadClauses(model, edited, onSpend);
    expect(r).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(2);
  });
});

describe('reasoning tier regression guard', () => {
  afterEach(() => { setSendForTests(); });

  it('keeps testArchitect, fixProposer, and reportWriter strictly on Sonnet 4.6 (reasoning tier)', async () => {
    const model = fixtureModel(['app']);
    const send = vi.fn()
      .mockResolvedValueOnce(reply({ citizens: [] }))
      .mockResolvedValueOnce(reply({
        clauseId: '10',
        newText: 'The recipient may acknowledge via app or authorised counter.',
        expectedEffect: 'Helps people without smartphone access.',
        tradeoff: 'Adds counter verification workload.',
        suggestedIntents: ['add_route'],
      }))
      .mockResolvedValueOnce(reply({
        summary: 'Ujian dijalankan ke atas 10 warganegara.',
        recommendations: ['Semak Fasal 10 untuk menambah saluran kaunter.'],
      }));
    setSendForTests(send);

    const arch = await proposeEdgeCases({
      model,
      factors: [{ key: 'appAccess', levels: ['yes', 'no'], measurable: { yes: true, no: true } }],
      uncovered: [],
      issues: [],
      existing: [],
    });
    expect(arch.ok).toBe(true);

    const fix = await proposeFix({
      model,
      issue: {
        id: 'CZ-001',
        key: '10:no_route',
        title: 'No counter route',
        clauseId: '10',
        severity: 'critical',
        kind: 'no_route',
        type: 'confirmed',
        status: 'open',
        firstSeenVersion: 1,
        history: [{ version: 1, status: 'open' }],
        witnessIds: ['c1'],
      },
    });
    expect(fix.ok).toBe(true);

    const report = await writeReport({
      versions: [{ number: 1, confirmed: true, changes: [], clausesChanged: [] }],
      evidence: { version: 1, citizensTested: 10, outcomes: { eligible: 8, blocked: 2 } },
      coverage: null,
      clausesNotTested: [],
      issues: [{ id: 'CZ-001', title: 'No counter route', clauseId: '10', severity: 'high', status: 'open', peopleAffected: 2 }],
      retests: [],
      dataSources: ['DOSM'],
      approvals: [],
      limits: [],
    });
    expect(report.ok).toBe(true);

    expect(send).toHaveBeenCalledTimes(3);
    for (const [input] of send.mock.calls as [ConverseCommandInput][]) {
      expect(input.modelId).toBe(config.models.reasoning);
    }
  });
});
