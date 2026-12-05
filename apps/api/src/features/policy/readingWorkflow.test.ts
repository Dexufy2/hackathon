import {
  fail, ok, splitClauses, type AiCall, type Clause, type PolicyRule, type Project, type ReadingChunk,
} from '@civic/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readClauses } from '../../services/ai/policyReader.js';
import { runReading } from './readingWorkflow.js';

vi.mock('../../services/ai/policyReader.js', () => ({ readClauses: vi.fn(), applyAnswers: vi.fn() }));
const mockReadClauses = vi.mocked(readClauses);

const UNREAD = "Couldn't read this clause. Check it yourself.";
const noop = (): void => {};

/** Builds one page holding a title line and clauses numbered 1 to count. */
function policyPages(count: number): string[] {
  const lines = Array.from({ length: count }, (_, i) => `${i + 1}. Clause ${i + 1} pays households earning below RM${i + 1}000 a month.`);
  return [['Sample Aid Policy 2026', ...lines].join('\n')];
}

/** Builds an empty project to read into. */
function newProject(): Project {
  return {
    id: 'p-test', name: 'Test', createdAt: '2026-12-05T00:00:00.000Z', isExample: false,
    versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [],
  };
}

/** Builds a priced AI call for the fake reader. */
function fakeCall(purpose = 'policy reading'): AiCall {
  return { id: `ai-${Math.random()}`, purpose, modelId: 'test-model', inputTokens: 100, outputTokens: 50, latencyMs: 1, costUsd: 0.001, output: null, at: '2026-12-05T00:00:00.000Z' };
}

/** The words every honest fake rule quotes: the start of the clause's own text. */
function quoteOf(clause: Clause): string {
  return clause.text.split(' ').slice(1, 5).join(' ');
}

/** Builds an honest reading of a chunk: one rule per clause, quoting the clause exactly. */
function honestReading(chunk: Clause[]): ReadingChunk {
  return {
    readings: chunk.map((c) => ({ clauseId: c.id, status: 'rule', plainSummary: `Clause ${c.id} sets an income limit.`, quotes: [quoteOf(c)], ruleIds: [`R${c.id}`] })),
    rules: chunk.map((c): PolicyRule => ({
      id: `R${c.id}`, clauseId: c.id, quote: quoteOf(c), source: 'document', kind: 'eligibility', category: 'Household',
      conditions: [{ field: 'householdIncome', op: '<', value: Number(c.id) * 1000 }],
    })),
    questions: [],
  };
}

/** Removes everything a reading says about one clause. */
function without(reading: ReadingChunk, clauseId: string): ReadingChunk {
  return {
    readings: reading.readings.filter((r) => r.clauseId !== clauseId),
    rules: reading.rules.filter((r) => r.clauseId !== clauseId),
    questions: reading.questions.filter((q) => q.clauseId !== clauseId),
  };
}

/** Wraps a chunk reading as the reader's successful result. */
function answer(data: ReadingChunk) {
  return ok({ data, call: fakeCall() });
}

describe('runReading', () => {
  beforeEach(() => { mockReadClauses.mockReset(); });

  it('re-asks once for a missing clause and then marks it unclear', async () => {
    mockReadClauses.mockImplementation(async (chunk) => answer(without(honestReading(chunk), '7')));
    const r = await runReading(newProject(), policyPages(8), noop);
    const seven = r.ok && r.data.readings.find((x) => x.clauseId === '7');
    expect(seven).toMatchObject({ status: 'unclear', plainSummary: UNREAD });
    expect(mockReadClauses).toHaveBeenCalledTimes(2);
    expect(mockReadClauses.mock.calls[1]?.[0].map((c) => c.id)).toEqual(['7']);
    if (!r.ok) return;
    expect(r.data.questions).toEqual([{ id: 'Q1', clauseId: '7', text: "We couldn't read clause 7. What does it require?" }]);
    expect(r.data.readings.map((x) => x.clauseId)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
  });

  it('keeps the answer from the re-ask when it covers the missing clause', async () => {
    mockReadClauses
      .mockImplementationOnce(async (chunk) => answer(without(honestReading(chunk), '7')))
      .mockImplementationOnce(async (chunk) => answer(honestReading(chunk)));
    const r = await runReading(newProject(), policyPages(8), noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.readings.find((x) => x.clauseId === '7')).toMatchObject({ status: 'rule', ruleIds: ['R7'] });
    expect(r.data.questions).toEqual([]);
  });

  it('drops a rule whose quote is not in the document and marks its clause unclear', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const reading = honestReading(chunk);
      const fake = 'households earning below RM9,999 a month';
      return answer({
        ...reading,
        rules: reading.rules.map((rule) => (rule.clauseId === '3' ? { ...rule, quote: fake } : rule)),
        readings: reading.readings.map((x) => (x.clauseId === '5' ? { ...x, quotes: [fake] } : x)),
      });
    });
    const r = await runReading(newProject(), policyPages(6), noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.rules.find((rule) => rule.clauseId === '3')).toBeUndefined();
    expect(r.data.readings.find((x) => x.clauseId === '3')).toMatchObject({ status: 'unclear', ruleIds: [] });
    expect(r.data.readings.find((x) => x.clauseId === '5')).toMatchObject({ status: 'unclear', quotes: [] });
    expect(r.data.readings.find((x) => x.clauseId === '4')).toMatchObject({ status: 'rule' });
  });

  it('asks about every clause it marks unclear, once, so Confirm stays locked', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const reading = honestReading(chunk);
      return answer({
        rules: reading.rules.map((rule) => (rule.clauseId === '3' ? { ...rule, quote: 'not in the policy at all' } : rule)),
        readings: reading.readings.map((x) => (x.clauseId === '5' ? { ...x, status: 'unclear' as const } : x)),
        questions: [{ id: 'q', clauseId: '2', text: 'Is clause 2 monthly?' }],
      });
    });
    const r = await runReading(newProject(), policyPages(6), noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.questions).toEqual([
      { id: 'Q1', clauseId: '2', text: 'Is clause 2 monthly?' },
      { id: 'Q2', clauseId: '3', text: "We couldn't match our reading of clause 3 to its words. What does it require?" },
      { id: 'Q3', clauseId: '5', text: "We couldn't read clause 5. What does it require?" },
    ]);
    const unclear = r.data.readings.filter((x) => x.status === 'unclear').map((x) => x.clauseId);
    expect(unclear.every((id) => r.data.questions.some((q) => q.clauseId === id))).toBe(true);
  });

  it('lets the re-ask replace what the first pass said about a skipped clause', async () => {
    mockReadClauses
      .mockImplementationOnce(async (chunk) => {
        const reading = honestReading(chunk);
        return answer({ ...reading, readings: reading.readings.filter((x) => x.clauseId !== '7'), questions: [{ id: 'q', clauseId: '7', text: 'Old question?' }] });
      })
      .mockImplementationOnce(async (chunk) => answer(honestReading(chunk)));
    const r = await runReading(newProject(), policyPages(8), noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.rules.filter((rule) => rule.clauseId === '7').map((rule) => rule.id)).toEqual(['R7']);
    expect(r.data.readings.filter((x) => x.clauseId === '7')).toEqual([expect.objectContaining({ status: 'rule', ruleIds: ['R7'] })]);
    expect(r.data.questions).toEqual([]);
  });

  it('keeps no rules for a clause still missing after the re-ask, only the placeholder and its question', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const reading = honestReading(chunk);
      return answer({ ...reading, readings: reading.readings.filter((x) => x.clauseId !== '7') });
    });
    const r = await runReading(newProject(), policyPages(8), noop);
    if (!r.ok) throw new Error(r.error);
    expect(mockReadClauses).toHaveBeenCalledTimes(2);
    expect(r.data.rules.some((rule) => rule.clauseId === '7')).toBe(false);
    expect(r.data.readings.find((x) => x.clauseId === '7')).toEqual({ clauseId: '7', status: 'unclear', plainSummary: UNREAD, quotes: [], ruleIds: [] });
    expect(r.data.questions).toEqual([{ id: 'Q1', clauseId: '7', text: "We couldn't read clause 7. What does it require?" }]);
  });

  it('drops an eligibility rule with no conditions, which would cover everyone, and marks its clause unclear', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const reading = honestReading(chunk);
      return answer({ ...reading, rules: reading.rules.map((rule) => (rule.clauseId === '2' ? { ...rule, conditions: [] } : rule)) });
    });
    const r = await runReading(newProject(), policyPages(3), noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.rules.map((rule) => rule.id)).toEqual(['R1', 'R3']);
    expect(r.data.readings.find((x) => x.clauseId === '2')).toMatchObject({ status: 'unclear', ruleIds: [] });
  });

  it('drops readings, rules and questions about clauses outside the chunk', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const reading = honestReading(chunk);
      return answer({
        readings: [...reading.readings, { clauseId: '99', status: 'rule', plainSummary: 'Invented.', quotes: [], ruleIds: ['R99'] }],
        rules: [...reading.rules, { id: 'R99', clauseId: '99', quote: 'x', source: 'document', kind: 'list_required', appealAvailable: false }],
        questions: [{ id: 'q', clauseId: '99', text: 'About an invented clause?' }],
      });
    });
    const r = await runReading(newProject(), policyPages(4), noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.readings.map((x) => x.clauseId)).toEqual(['1', '2', '3', '4']);
    expect(r.data.rules.some((rule) => rule.clauseId === '99')).toBe(false);
    expect(r.data.questions).toEqual([]);
  });

  it('numbers questions across chunks, strips answers, forces document source and keeps rule ids unique', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const first = chunk[0] as Clause;
      const reading = honestReading(chunk);
      return answer({
        readings: reading.readings.map((x) => ({ ...x, ruleIds: ['R1'] })),
        rules: reading.rules.map((rule) => ({ ...rule, id: rule.clauseId === first.id ? 'R1' : rule.id, source: 'officer' as const })),
        questions: [{ id: 'q', clauseId: first.id, text: `Is clause ${first.id} monthly?`, answer: { kind: 'confirm' } }],
      });
    });
    const r = await runReading(newProject(), policyPages(14), noop);
    if (!r.ok) throw new Error(r.error);
    const ids = r.data.rules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(14);
    expect(r.data.rules.every((rule) => rule.source === 'document')).toBe(true);
    for (const reading of r.data.readings) {
      const own = r.data.rules.filter((rule) => rule.clauseId === reading.clauseId).map((rule) => rule.id);
      expect(reading.ruleIds).toEqual(own);
    }
    expect(r.data.questions).toEqual([
      { id: 'Q1', clauseId: '1', text: 'Is clause 1 monthly?' },
      { id: 'Q2', clauseId: '13', text: 'Is clause 13 monthly?' },
    ]);
  });

  it('records every AI call in the project log, including failed attempts reported through onSpend', async () => {
    mockReadClauses.mockImplementation(async (chunk, _context, onSpend) => {
      onSpend?.(fakeCall('failed attempt'));
      return answer(honestReading(chunk));
    });
    const project = newProject();
    await runReading(project, policyPages(14), noop);
    expect(project.aiLog.map((call) => call.purpose).sort()).toEqual(['failed attempt', 'failed attempt', 'policy reading', 'policy reading']);
  });

  it('stops with the AI error when a chunk cannot be read', async () => {
    mockReadClauses.mockResolvedValue(fail('Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.', 'auth_expired'));
    const r = await runReading(newProject(), policyPages(4), noop);
    expect(r).toMatchObject({ ok: false, kind: 'auth_expired' });
  });

  it('reads chunks of at most 12 clauses with at most 3 in flight', async () => {
    let inFlight = 0;
    let most = 0;
    mockReadClauses.mockImplementation(async (chunk) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return answer(honestReading(chunk));
    });
    const r = await runReading(newProject(), policyPages(40), noop);
    expect(r.ok).toBe(true);
    expect(mockReadClauses.mock.calls.map(([chunk]) => chunk.length)).toEqual([12, 12, 12, 4]);
    expect(most).toBe(3);
  });

  it('reads every chunk with the title and the definitions clauses', async () => {
    mockReadClauses.mockImplementation(async (chunk) => answer(honestReading(chunk)));
    const pages = ['Bantuan Keluarga 2026\n1. Tafsiran: isi rumah means people who live together.\n2. Households earning below RM4,000 qualify.'];
    await runReading(newProject(), pages, noop);
    const context = mockReadClauses.mock.calls[0]?.[1];
    expect(context?.title).toBe('Bantuan Keluarga 2026');
    expect(context?.definitions.map((c) => c.id)).toEqual(['1']);
    expect(splitClauses(pages)).toHaveLength(2);
  });
});
