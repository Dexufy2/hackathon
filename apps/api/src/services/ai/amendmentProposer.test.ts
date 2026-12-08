import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import type { Issue, PolicyModel } from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSendForTests } from '../bedrockService.js';
import { proposeAmendments } from './amendmentProposer.js';

/** Builds a Converse reply whose only content is one tool call with the given input. */
function reply(input: unknown): ConverseCommandOutput {
  return {
    output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'tool', input: input as never } }] } },
    stopReason: 'tool_use', usage: { inputTokens: 2000, outputTokens: 400, totalTokens: 2400 }, metrics: { latencyMs: 5 }, $metadata: {},
  };
}

/** Reads the system and user prompt text out of a Converse input. */
function promptsOf(input: ConverseCommandInput): { system: string; prompt: string } {
  return { system: input.system?.[0]?.text ?? '', prompt: input.messages?.[0]?.content?.[0]?.text ?? '' };
}

const model: PolicyModel = {
  family: 'household_cash_aid',
  clauses: [
    { id: '3', page: 1, text: 'Recipients are determined from STR recipient data.' },
    { id: '7', page: 1, text: 'No new applications or appeals are opened.' },
    { id: '9', page: 2, text: 'Activate in the S Pay Global app.' },
    { id: '10', page: 2, text: 'Acknowledge in the S Pay Global app.' },
  ],
  readings: [],
  rules: [
    { id: 'R3', clauseId: '3', quote: 'STR', source: 'document', kind: 'list_required', appealAvailable: false },
    { id: 'R7', clauseId: '7', quote: 'No appeals', source: 'document', kind: 'list_required', appealAvailable: false },
    { id: 'R9', clauseId: '9', quote: 'app', source: 'document', kind: 'step', stepName: 'activate', order: 1, channels: ['app'], proxyAllowed: false },
    { id: 'R10', clauseId: '10', quote: 'app', source: 'document', kind: 'step', stepName: 'acknowledge', order: 2, channels: ['app'], proxyAllowed: false },
  ],
  questions: [],
};

function issue(id: string, clauseId: string, title: string): Issue {
  return {
    id, key: `${clauseId}:x`, kind: 'no_route', severity: 'critical', type: 'confirmed', title, clauseId,
    witnessIds: ['CZ-ROW-0001', 'CZ-ROW-0002'], firstSeenVersion: 1, status: 'open', history: [],
  };
}

// Four issues on three clauses: two sit on clause 10.
const issues = [
  issue('CZ-001', '3', 'People not on the recipient list have no way to appeal'),
  issue('CZ-002', '9', 'No way to complete activate without the app'),
  issue('CZ-003', '10', 'No way to complete acknowledge without the app'),
  issue('CZ-004', '10', 'Nobody can acknowledge for a bedridden recipient'),
];

const PLAN = {
  amendments: [
    { clauseId: '3', newText: 'Recipients come from STR data. Others may appeal within 30 days.', addressesIssueIds: ['CZ-001'], rationale: 'Adds an appeal route.' },
    { clauseId: '7', newText: 'Appeals are accepted as clause 3 sets out.', addressesIssueIds: ['CZ-001'], rationale: 'Keeps clause 7 consistent.' },
    { clauseId: '9', newText: 'Activate in the app or at an authorised counter.', addressesIssueIds: ['CZ-002'], rationale: 'Adds a counter.' },
    { clauseId: '10', newText: 'Acknowledge in the app or at a counter; a named representative may act.', addressesIssueIds: ['CZ-003', 'CZ-004'], rationale: 'One rewrite fixes both.' },
  ],
  suggestedIntents: ['add_route'],
};

describe('proposeAmendments', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); vi.restoreAllMocks(); });

  it('makes exactly one reasoning call for all issues, grouped by clause, and keeps one amendment per clause', async () => {
    const send = vi.fn().mockResolvedValue(reply(PLAN));
    setSendForTests(send);
    const r = await proposeAmendments({ issues, model });
    expect(send).toHaveBeenCalledTimes(1);
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/Amend each clause at most once/);
    expect(system).toMatch(/Preserve the policy's objectives, intended eligibility restrictions/);
    expect(prompt).toMatch(/3 clauses have issues/);
    expect(prompt).toMatch(/Clause 10:\n- CZ-003[^\n]*\n- CZ-004/);
    expect(prompt).toMatch(/Related clauses to keep consistent: 7/);
    expect(prompt).not.toMatch(/CZ-ROW-0001/);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.data.amendments.map((a) => [a.clauseId, a.addressesIssueIds])).toEqual([
      ['3', ['CZ-001']], ['7', ['CZ-001']], ['9', ['CZ-002']], ['10', ['CZ-003', 'CZ-004']],
    ]);
    expect(r.data.data.amendments[0]?.originalText).toBe('Recipients are determined from STR recipient data.');
    expect(r.data.data.intents).toEqual(['add_route']);
    expect(r.data.data.unaddressedIssueIds).toEqual([]);
    expect(r.data.call.purpose).toBe('amendment proposal');
  });

  it('asks the draft to chase a barrier into other clauses and to keep text outside the changed provision', async () => {
    const send = vi.fn().mockResolvedValue(reply(PLAN));
    setSendForTests(send);
    await proposeAmendments({ issues, model });
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/read every other clause for a requirement that would still block the same people/);
    expect(system).toMatch(/Amend that clause too, as in rule 2, or[^.]*name the clause and the barrier in the rationale/);
    expect(system).toMatch(/Never let the barrier simply move to another clause/);
    expect(system).toMatch(/newText rewrites only the provision being changed/);
    expect(system).toMatch(/Never delete or shorten text outside the provision you change/);
    expect(prompt).toMatch(/check the other clauses for a requirement that still blocks the same people/);
  });

  it('asks for a one-line trade-off on each amendment and carries it into the draft', async () => {
    const withTradeoff = { ...PLAN, amendments: [{ ...PLAN.amendments[2]!, tradeoff: '  Counters need staff on the activation days.  ' }] };
    const send = vi.fn().mockResolvedValue(reply(withTradeoff));
    setSendForTests(send);
    const r = await proposeAmendments({ issues, model });
    expect(promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput).system).toMatch(/tradeoff says in one plain sentence what the change costs or risks/);
    expect(r.ok && r.data.data.amendments[0]?.tradeoff).toBe('Counters need staff on the activation days.');
  });

  it('asks for only the agencies the policy names, and flags a new one for the officer to check', async () => {
    const withAgency = { ...model, clauses: model.clauses.map((c) => (c.id === '9' ? { ...c, text: 'Activate in the S Pay Global app or at a BSN branch.' } : c)) };
    const jkm = { ...PLAN, amendments: [{ clauseId: '9', newText: 'Activate in the app, at a BSN branch or at a JKM counter.', addressesIssueIds: ['CZ-002'], rationale: 'Adds a counter.' }] };
    const send = vi.fn().mockResolvedValue(reply(jkm));
    setSendForTests(send);
    const r = await proposeAmendments({ issues, model: withAgency });
    const { system } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/Name only agencies, offices, channels, apps and places that the policy text already names/);
    expect(r.ok && r.data.data.amendments[0]?.rationale).toBe('Adds a counter. Check before approving: it names JKM, which the policy text does not.');
  });

  it('refuses a plan with no usable amendment and still reports the billed call', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ amendments: [{ clauseId: '99', newText: 'x', addressesIssueIds: ['CZ-001'], rationale: 'r' }], suggestedIntents: [] })));
    const spend = vi.fn();
    const r = await proposeAmendments({ issues, model }, spend);
    expect(r).toMatchObject({ ok: false, kind: 'invalid_output' });
    expect(spend).toHaveBeenCalledTimes(1);
  });
});
