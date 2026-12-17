import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { fixtureCitizens, fixtureModel, runJourney, type Citizen, type Clause, type Issue } from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config/env.js';
import { setSendForTests } from '../bedrockService.js';
import { answerAboutIssue, type AskInput } from './issueExplainer.js';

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

/** Bob from Appendix A as a private row: RM3,900 from the officer's file, and he can't use the app. */
function rowCitizen(): Citizen {
  const bob = fixtureCitizens()[1] as Citizen;
  return { ...bob, id: 'CZ-ROW-0042', story: 'From your list, row 42.', facts: bob.facts.map((fact) => ({ ...fact, source: 'data' as const })), origin: 'private_row' };
}

const model = fixtureModel(['app']);
const clause = model.clauses[1] as Clause;
const citizen = rowCitizen();
const issue: Issue = {
  id: 'CZ-001', key: '10:step:acknowledge:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
  title: 'No way to complete acknowledge without the app', clauseId: '10', witnessIds: [citizen.id],
  firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }],
};
const input: AskInput = { model, issue, clause, witnesses: [{ citizen, journey: runJourney(model, 1, citizen) }], question: 'Who could help Bob here?' };
const ANSWER = { answer: 'Clause 10 allows only the app, so people who cannot use it are blocked.', clauseIds: ['10', '99'] };

describe('answerAboutIssue', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); vi.restoreAllMocks(); });

  it('asks the fast model with 700 max tokens and keeps only clause ids the policy has', async () => {
    const send = vi.fn().mockResolvedValue(reply(ANSWER));
    setSendForTests(send);
    const r = await answerAboutIssue(input);
    expect(r).toMatchObject({ ok: true, data: { data: { answer: ANSWER.answer, clauseIds: ['10'] }, call: { purpose: 'ask about an issue' } } });
    const sent = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(sent.modelId).toBe(config.models.fast);
    expect(sent.inferenceConfig).toEqual({ maxTokens: 700 });
  });

  it('answers only from the clause and journeys, and says when it does not know', async () => {
    const send = vi.fn().mockResolvedValue(reply(ANSWER));
    setSendForTests(send);
    await answerAboutIssue(input);
    const { system } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/only from the clause and the test citizens' journeys/i);
    expect(system).toMatch(/don't know/i);
    expect(system).toMatch(/never decide/i);
  });

  it('suggests a change to the clause when asked how to fix it, and says when the clause and a journey disagree', async () => {
    const send = vi.fn().mockResolvedValue(reply(ANSWER));
    setSendForTests(send);
    await answerAboutIssue(input);
    const { system } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/how to fix the issue and a journey is Blocked or Unknown at this clause, suggest one or two changes/i);
    expect(system).toMatch(/retest/i);
    expect(system).toMatch(/no journey is Blocked or Unknown at this clause, say plainly/i);
    expect(system).toMatch(/clause text and a journey step disagree, say so/i);
  });

  it('describes a private-row witness by levels, labels and journey steps, never raw income, name, story or row id', async () => {
    const send = vi.fn().mockResolvedValue(reply(ANSWER));
    setSendForTests(send);
    await answerAboutIssue(input);
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    for (const text of [issue.title, clause.text, 'Person 1', 'incomeBand: below', 'appAccess: not_usable', "Can't use the app",
      'Outcome decided by the rules engine: Blocked', "Can't use the app and clause 10 allows no other way to acknowledge",
      'Who is covered: Household (clause 4): pass', 'Who could help Bob here?']) {
      expect(prompt).toContain(text);
    }
    // The officer's own question may name Bob; nothing the app adds does.
    const added = `${system}\n${prompt.replace('Who could help Bob here?', '')}`;
    for (const secret of ['3900', '3,900', 'Bob', 'row 42', 'CZ-ROW', '0042', 'fisherman', 'Sibu']) expect(added).not.toContain(secret);
  });

  it('sends at most 5 witnesses', async () => {
    const send = vi.fn().mockResolvedValue(reply(ANSWER));
    setSendForTests(send);
    const witnesses = fixtureCitizens().map((c) => ({ citizen: c, journey: runJourney(model, 1, c) }));
    await answerAboutIssue({ ...input, witnesses });
    const { prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(prompt).toContain('Person 5');
    expect(prompt).not.toContain('Person 6');
  });

  it('works out which people each fact is true of, so the model never counts them itself', async () => {
    const send = vi.fn().mockResolvedValue(reply(ANSWER));
    setSendForTests(send);
    const witnesses = fixtureCitizens().slice(0, 4).map((c) => ({ citizen: c, journey: runJourney(model, 1, c) }));
    await answerAboutIssue({ ...input, witnesses });
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    const lines = prompt.split('Who each fact is true of:')[1]!.split('\n').filter((line) => line.startsWith('- '));
    // Each person is in exactly one group of every test level, and the groups match that person's own description.
    for (let n = 1; n <= witnesses.length; n += 1) {
      const own = prompt.split(`Person ${n}, described by test levels: `)[1]!.split('\n')[0]!.split(', ');
      for (const level of own) expect(lines.find((line) => line.startsWith(`- ${level}: `))).toMatch(new RegExp(`all 4 shown|Person ${n}\\b`));
    }
    expect(system).toContain('never count or regroup people yourself');
  });

  it('fails with the error kind when the call fails', async () => {
    vi.useFakeTimers();
    try {
      setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' })));
      const pending = answerAboutIssue(input);
      await vi.runAllTimersAsync();
      expect(await pending).toMatchObject({ ok: false, kind: 'throttled' });
    } finally {
      vi.useRealTimers();
    }
  });
});
