import type { ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import {
  chunkClauses, fail, ok, splitClauses, type AiCall, type Clause, type PolicyRule, type ReadingChunk,
} from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readClauses } from '../../services/ai/policyReader.js';
import { setSendForTests } from '../../services/bedrockService.js';
import type { JobEvent } from '../../services/jobService.js';
import { MAX_READING_CHUNKS, runReading } from './readingWorkflow.js';

vi.mock('../../services/ai/policyReader.js', () => ({ readClauses: vi.fn(), applyAnswers: vi.fn() }));
vi.mock('../../services/spendLedger.js', () => ({
  spentSoFar: vi.fn(async () => ({ ok: true, data: 0 })),
  recordSpend: vi.fn(async (usd: number) => ({ ok: true, data: usd })),
}));
const mockReadClauses = vi.mocked(readClauses);

const UNREAD = "Couldn't read this clause. Check it yourself.";
const noop = (): void => {};

/** Builds one page holding a title line and short clauses numbered 1 to count. */
function policyPages(count: number): string[] {
  const lines = Array.from({ length: count }, (_, i) => `${i + 1}. Clause ${i + 1} pays households earning below RM${i + 1}000 a month.`);
  return [['Sample Aid Policy 2026', ...lines].join('\n')];
}

/** Builds a large multi-chunk policy where each clause consumes ~400 tokens (~1600 chars). */
function largePolicyPages(count: number): string[] {
  const filler = 'Detailed eligibility conditions and administrative verification procedures apply to every household member registered in Sarawak. '.repeat(12);
  const lines = Array.from(
    { length: count },
    (_, i) => `${i + 1}. Clause ${i + 1} pays households earning below RM${i + 1}000 a month. ${filler}`,
  );
  return [['Large Aid Policy 2026', ...lines].join('\n')];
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

/** A section filter answer that skips nothing, so a long test policy's filter call never reaches Bedrock. */
function keepEverySection(): ConverseCommandOutput {
  return {
    output: {
      message: {
        role: 'assistant',
        content: [{ toolUse: { toolUseId: 't-filter', name: 'select_sections_to_skip', input: { skipSectionIds: [] } as never } }],
      },
    },
    stopReason: 'tool_use',
    usage: { inputTokens: 100, outputTokens: 10, totalTokens: 110 },
    metrics: { latencyMs: 1 },
    $metadata: {},
  };
}

describe('runReading', () => {
  beforeEach(() => { mockReadClauses.mockReset(); });
  afterEach(() => { setSendForTests(); });

  it('re-asks once for a missing clause and then marks it unclear', async () => {
    mockReadClauses.mockImplementation(async (chunk) => answer(without(honestReading(chunk), '7')));
    const r = await runReading(policyPages(8), noop, noop);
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
    const r = await runReading(policyPages(8), noop, noop);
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
    const r = await runReading(policyPages(6), noop, noop);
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
    const r = await runReading(policyPages(6), noop, noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.questions).toEqual([
      { id: 'Q1', clauseId: '2', text: 'Is clause 2 monthly?' },
      { id: 'Q2', clauseId: '3', text: "Some words we relied on for clause 3 aren't in it. We read it as: \"Clause 3 sets an income limit.\" Is that what it requires?", proposedReading: 'Clause 3 sets an income limit.' },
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
    const r = await runReading(policyPages(8), noop, noop);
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
    const r = await runReading(policyPages(8), noop, noop);
    if (!r.ok) throw new Error(r.error);
    expect(mockReadClauses).toHaveBeenCalledTimes(2);
    expect(r.data.rules.some((rule) => rule.clauseId === '7')).toBe(false);
    expect(r.data.readings.find((x) => x.clauseId === '7')).toEqual({ clauseId: '7', status: 'unclear', plainSummary: UNREAD, quotes: [], ruleIds: [] });
    expect(r.data.questions).toEqual([{ id: 'Q1', clauseId: '7', text: "We couldn't read clause 7. What does it require?" }]);
  });

  it('keeps an eligibility rule with no conditions as a category that can only be unknown, and lists it as not modelled', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const reading = honestReading(chunk);
      return answer({ ...reading, rules: reading.rules.map((rule) => (rule.clauseId === '2' ? { ...rule, conditions: [] } : rule)) });
    });
    const r = await runReading(policyPages(3), noop, noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.rules.map((rule) => rule.id)).toEqual(['R1', 'R2', 'R3']);
    expect(r.data.readings.find((x) => x.clauseId === '2')).toMatchObject({ status: 'rule', ruleIds: ['R2'], notModelled: [expect.any(String)] });
    expect(r.data.questions).toEqual([]);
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
    const r = await runReading(policyPages(4), noop, noop);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.readings.map((x) => x.clauseId)).toEqual(['1', '2', '3', '4']);
    expect(r.data.rules.some((rule) => rule.clauseId === '99')).toBe(false);
    expect(r.data.questions).toEqual([]);
  });

  it('reads a short policy in a single token-budgeted pass and normalizes questions/rules', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const first = chunk[0] as Clause;
      const reading = honestReading(chunk);
      return answer({
        readings: reading.readings.map((x) => ({ ...x, ruleIds: ['R1'] })),
        rules: reading.rules.map((rule) => ({ ...rule, id: rule.clauseId === first.id ? 'R1' : rule.id, source: 'officer' as const })),
        questions: [{ id: 'q', clauseId: first.id, text: `Is clause ${first.id} monthly?`, answer: { kind: 'confirm' } }],
      });
    });
    const r = await runReading(policyPages(14), noop, noop);
    if (!r.ok) throw new Error(r.error);
    expect(mockReadClauses).toHaveBeenCalledTimes(1);
    expect(r.data.rules).toHaveLength(14);
    expect(r.data.rules.every((rule) => rule.source === 'document')).toBe(true);
    for (const reading of r.data.readings) {
      const own = r.data.rules.filter((rule) => rule.clauseId === reading.clauseId).map((rule) => rule.id);
      expect(reading.ruleIds).toEqual(own);
    }
    expect(r.data.questions).toEqual([{ id: 'Q1', clauseId: '1', text: 'Is clause 1 monthly?' }]);
  });

  it('numbers questions across token-budgeted chunks and keeps rule ids unique on large policies', async () => {
    mockReadClauses.mockImplementation(async (chunk) => {
      const first = chunk[0] as Clause;
      const reading = honestReading(chunk);
      return answer({
        readings: reading.readings,
        rules: reading.rules.map((rule) => ({ ...rule, id: rule.clauseId === first.id ? 'R1' : rule.id, source: 'officer' as const })),
        questions: [{ id: 'q', clauseId: first.id, text: `Is clause ${first.id} monthly?`, answer: { kind: 'confirm' } }],
      });
    });
    const r = await runReading(largePolicyPages(16), noop, noop);
    if (!r.ok) throw new Error(r.error);
    expect(mockReadClauses.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(new Set(r.data.rules.map((rule) => rule.id)).size).toBe(16);
    // One question per chunk, plus the safety net's: the filler names Sarawak, which no rule checks.
    expect(r.data.questions.filter((q) => q.text.endsWith('monthly?'))).toHaveLength(mockReadClauses.mock.calls.length);
    expect(r.data.questions.map((q) => q.id)).toEqual(Array.from({ length: r.data.questions.length }, (_, i) => `Q${i + 1}`));
  });

  it('sends every AI call to the spend log, including failed attempts reported through onSpend', async () => {
    mockReadClauses.mockImplementation(async (chunk, _context, onSpend) => {
      onSpend?.(fakeCall('failed attempt'));
      return answer(honestReading(chunk));
    });
    const calls: AiCall[] = [];
    await runReading(largePolicyPages(16), noop, (call) => { calls.push(call); });
    const chunkCount = mockReadClauses.mock.calls.length;
    expect(chunkCount).toBeGreaterThanOrEqual(2);
    expect(calls.filter((c) => c.purpose === 'failed attempt')).toHaveLength(chunkCount);
    expect(calls.filter((c) => c.purpose === 'policy reading')).toHaveLength(chunkCount);
  });

  it('auto-splits a dense chunk in half on max_tokens and succeeds cleanly', async () => {
    const events: JobEvent[] = [];
    const calls: AiCall[] = [];
    mockReadClauses.mockImplementation(async (chunk, _context, onSpend) => {
      if (chunk.length > 4) {
        onSpend?.(fakeCall('policy reading (cut off)'));
        return fail('The AI answer was cut off', 'max_tokens');
      }
      return answer(honestReading(chunk));
    });

    const r = await runReading(policyPages(8), (e) => { events.push(e); }, (c) => { calls.push(c); });
    if (!r.ok) throw new Error(r.error);

    // 8 -> max_tokens -> split into [4, 4] -> both succeed!
    expect(mockReadClauses).toHaveBeenCalledTimes(3);
    expect(mockReadClauses.mock.calls.map(([chunk]) => chunk.length)).toEqual([8, 4, 4]);
    expect(r.data.clauses).toHaveLength(8);
    expect(r.data.readings).toHaveLength(8);
    expect(r.data.rules).toHaveLength(8);
    expect(events.some((e) => e.type === 'progress' && /splitting into 4 and 4/i.test(e.message))).toBe(true);
    expect(calls.map((c) => c.purpose)).toEqual(['policy reading (cut off)', 'policy reading', 'policy reading']);
  });

  it('degrades gracefully when a single-clause chunk hits max_tokens without re-asking it', async () => {
    const events: JobEvent[] = [];
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      mockReadClauses.mockImplementation(async (chunk) => {
        if (chunk.some((c) => c.id === '2')) {
          return fail('The AI answer was cut off', 'max_tokens');
        }
        return answer(honestReading(chunk));
      });

      const r = await runReading(policyPages(3), (e) => { events.push(e); }, noop);
      if (!r.ok) throw new Error(r.error);

      // Initial [1,2,3] -> splits [1] and [2,3] -> [2,3] splits [2] and [3] -> [2] hits max_tokens once, no pass-2 re-ask!
      expect(mockReadClauses).toHaveBeenCalledTimes(5);
      expect(mockReadClauses.mock.calls.map(([c]) => c.map((x) => x.id))).toEqual([
        ['1', '2', '3'],
        ['1'],
        ['2', '3'],
        ['2'],
        ['3'],
      ]);
      expect(r.data.readings.find((x) => x.clauseId === '1')).toMatchObject({ status: 'rule', ruleIds: ['R1'] });
      expect(r.data.readings.find((x) => x.clauseId === '3')).toMatchObject({ status: 'rule', ruleIds: ['R3'] });
      expect(r.data.readings.find((x) => x.clauseId === '2')).toEqual({
        clauseId: '2',
        status: 'unclear',
        plainSummary: 'The AI could not read this clause in one pass. Check it yourself.',
        quotes: [],
        ruleIds: [],
      });
      expect(r.data.questions).toEqual([{
        id: 'Q1',
        clauseId: '2',
        text: 'The AI could not read clause 2 in one pass. What does it require?',
      }]);
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Clause 2 hit AI output limit; marked for manual review.'));
      expect(events.some((e) => e.type === 'progress' && /Clause 2 hit the output limit; marked for manual review\./.test(e.message))).toBe(true);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('marks every clause of a chunk still cut off 3 splits deep as unclear, each with a question, and re-asks none', async () => {
    const events: JobEvent[] = [];
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      mockReadClauses.mockImplementation(async (chunk) => (chunk.length > 1 ? fail('The AI answer was cut off', 'max_tokens') : answer(honestReading(chunk))));
      const r = await runReading(policyPages(16), (e) => { events.push(e); }, noop);
      if (!r.ok) throw new Error(r.error);

      // 16 -> 8 + 8 -> four 4s -> eight 2s, each still cut off at the depth cap: 1 + 2 + 4 + 8 reads.
      expect(mockReadClauses).toHaveBeenCalledTimes(15);
      expect(r.data.readings.map((reading) => reading.status)).toEqual(Array(16).fill('unclear'));
      expect(r.data.questions.map((question) => question.clauseId)).toEqual(r.data.clauses.map((clause) => clause.id));
      expect(r.data.questions[0]?.text).toBe('The AI could not read clause 1 in one pass. What does it require?');
      expect(events).toContainEqual({ type: 'progress', message: 'Clauses 1 to 2 hit the output limit; marked for manual review.' });
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('stops splitting after 30 extra reads in one run and sends the rest to manual review, dropping no clause', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      setSendForTests(vi.fn().mockResolvedValue(keepEverySection()));
      mockReadClauses.mockImplementation(async (chunk) => (chunk.length > 1 ? fail('The AI answer was cut off', 'max_tokens') : answer(honestReading(chunk))));
      const pages = largePolicyPages(21);
      const r = await runReading(pages, noop, noop);
      if (!r.ok) throw new Error(r.error);

      expect(mockReadClauses).toHaveBeenCalledTimes(chunkClauses(splitClauses(pages)).length + 30);
      expect(r.data.readings).toHaveLength(21);
      const unclear = r.data.readings.filter((reading) => reading.status === 'unclear').map((reading) => reading.clauseId);
      expect(unclear.length).toBeGreaterThan(0);
      // Clause 1 also keeps the question every reading of this policy asks, about the "Sarawak" it names.
      const reviewQuestions = r.data.questions.filter((question) => question.text.startsWith('The AI could not read clause'));
      expect(reviewQuestions.map((question) => question.clauseId)).toEqual(unclear);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('reads a policy at the 300,000-character upload limit without refusing it', async () => {
    setSendForTests(vi.fn().mockResolvedValue(keepEverySection()));
    mockReadClauses.mockImplementation(async (chunk) => answer(honestReading(chunk)));
    const pages = largePolicyPages(185);
    expect(pages[0]?.length).toBeGreaterThanOrEqual(300_000);
    const r = await runReading(pages, noop, noop);
    expect(r.ok).toBe(true);
    expect(mockReadClauses.mock.calls.length).toBeLessThanOrEqual(MAX_READING_CHUNKS);
  });

  it(`refuses a document that needs more than ${MAX_READING_CHUNKS} reading chunks, before reading any`, async () => {
    setSendForTests(vi.fn().mockResolvedValue(keepEverySection()));
    const filler = 'Households earning below RM4,000 a month qualify after their income is verified. '.repeat(180);
    const lines = Array.from({ length: MAX_READING_CHUNKS + 1 }, (_, i) => `${i + 1}. Clause ${i + 1} sets an income limit. ${filler}`);
    const r = await runReading([['Dense Aid Policy 2026', ...lines].join('\n')], noop, noop);
    expect(r).toEqual({ ok: false, error: 'This document is split into too many small parts to read. Upload the policy on its own.', kind: 'too_large' });
    expect(mockReadClauses).not.toHaveBeenCalled();
  });

  it('stops with the AI error when a chunk cannot be read', async () => {
    mockReadClauses.mockResolvedValue(fail('Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.', 'auth_expired'));
    const r = await runReading(policyPages(4), noop, noop);
    expect(r).toMatchObject({ ok: false, kind: 'auth_expired' });
  });

  it('reads large multi-chunk policies with at most 3 chunks in flight', async () => {
    let inFlight = 0;
    let most = 0;
    mockReadClauses.mockImplementation(async (chunk) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return answer(honestReading(chunk));
    });
    const r = await runReading(largePolicyPages(32), noop, noop);
    expect(r.ok).toBe(true);
    expect(mockReadClauses.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(most).toBe(3);
  });

  it('reads every chunk with the title and the definitions clauses', async () => {
    mockReadClauses.mockImplementation(async (chunk) => answer(honestReading(chunk)));
    const pages = ['# Bantuan Keluarga 2026\n1. Tafsiran: isi rumah means people who live together.\n2. Households earning below RM4,000 qualify.'];
    await runReading(pages, noop, noop);
    const context = mockReadClauses.mock.calls[0]?.[1];
    expect(context?.title).toBe('Bantuan Keluarga 2026');
    expect(context?.definitions.map((c) => c.id)).toEqual(['1']);
    expect(splitClauses(pages)).toHaveLength(2);
  });

  it('skips boilerplate sections via sectionFilter with deterministic no_rule readings, zero blocking questions, and accurate progress', async () => {
    const adminFiller =
      'Kerajaan negeri komited memperkukuh kesejahteraan sosial serta pembangunan mampan di seluruh bahagian dan daerah untuk manfaat masyarakat umum secara menyeluruh. '.repeat(8);
    const pages = [
      [
        '# Garis Panduan Bantuan SKAS 2026',
        '1. Kata Aluan',
        `1.1 Kata Aluan Menteri Besar. ${adminFiller}`,
        `1.2 Prakata Ketua Setiausaha. ${adminFiller}`,
        '2. Latar Belakang',
        `2.1 Latar belakang sejarah program bantuan negeri. ${adminFiller}`,
        `2.2 Visi dan misi jabatan untuk kesejahteraan rakyat. ${adminFiller}`,
        '3. Carta Organisasi dan Tadbir Urus',
        `3.1 Carta organisasi jawatankuasa pemandu dan urus setia. ${adminFiller}`,
        `3.2 Tadbir urus mesyuarat jawatankuasa induk. ${adminFiller}`,
        '4. Penghargaan dan Penutup',
        `4.1 Penghargaan kepada semua agensi yang terlibat. ${adminFiller}`,
        `4.2 Penutup garis panduan pentadbiran. ${adminFiller}`,
        '5. Tafsiran',
        '5.1 Tafsiran: Isi rumah bermaksud keluarga yang tinggal bersama.',
        '5.2 Pemohon bermaksud warganegara Malaysia di Sarawak.',
        '6. Syarat Kelayakan',
        '6.1 Pendapatan isi rumah tidak melebihi RM5,000 sebulan.',
        '6.2 Warga emas dengan pendapatan bawah RM5,000 layak menerima bantuan.',
        '6.3 Bujang dengan pendapatan bawah RM2,500 layak menerima bantuan.',
        '6.4 Rayuan dibuka sebelum tarikh tutup pada 30 Jun 2026.',
        '6.5 Pengecualian terpakai kepada bukan warganegara.',
      ].join('\n'),
    ];

    const filterSend = vi.fn().mockResolvedValue({
      output: {
        message: {
          role: 'assistant',
          content: [{
            toolUse: {
              toolUseId: 't-filter',
              name: 'select_sections_to_skip',
              input: { skipSectionIds: ['S1', 'S2', 'S3', 'S4'] } as never,
            },
          }],
        },
      },
      stopReason: 'tool_use',
      usage: { inputTokens: 1600, outputTokens: 80, totalTokens: 1680 },
      metrics: { latencyMs: 10 },
      $metadata: {},
    } satisfies ConverseCommandOutput);
    setSendForTests(filterSend);

    mockReadClauses.mockImplementation(async (chunk) => answer(honestReading(chunk)));

    const events: JobEvent[] = [];
    const calls: AiCall[] = [];
    const r = await runReading(pages, (e) => { events.push(e); }, (c) => { calls.push(c); });
    if (!r.ok) throw new Error(r.error);

    const allClauses = splitClauses(pages);
    const skippedIds = ['1', '1.1', '1.2', '2', '2.1', '2.2', '3', '3.1', '3.2', '4', '4.1', '4.2'];
    const keptIds = allClauses.map((c) => c.id).filter((id) => !skippedIds.includes(id));

    // Filter ran once via Haiku and its AI call was logged alongside policy reading calls
    expect(filterSend).toHaveBeenCalledTimes(1);
    expect(calls.some((c) => c.purpose === 'section relevance filter')).toBe(true);

    // readClauses NEVER saw any skipped boilerplate clause (nor re-asked them in pass 2)
    const sentToReader = mockReadClauses.mock.calls.flatMap(([chunk]) => chunk.map((c) => c.id));
    expect(sentToReader).toEqual(keptIds);
    for (const id of skippedIds) expect(sentToReader).not.toContain(id);

    // Model retains ALL clauses in original order
    expect(r.data.clauses.map((c) => c.id)).toEqual(allClauses.map((c) => c.id));

    // Skipped clauses get deterministic no_rule readings and ZERO questions (Confirm stays unblocked!)
    for (const id of skippedIds) {
      expect(r.data.readings.find((reading) => reading.clauseId === id)).toEqual({
        clauseId: id,
        status: 'no_rule',
        plainSummary: 'Skipped non-rule background or administrative section.',
        quotes: [],
        ruleIds: [],
      });
    }
    // Only the safety net asks: the kept clauses name citizenship, a state and a household type no fake rule checks.
    expect(r.data.questions.filter((q) => !q.proposedReading?.startsWith('Our '))).toEqual([]);

    // Progress events emit skipped notice followed by Found <kept> matching frontend ^Found (\d+) clauses?\b regex
    const progressMessages = events
      .filter((e): e is Extract<JobEvent, { type: 'progress' }> => e.type === 'progress')
      .map((e) => e.message);
    expect(progressMessages[0]).toBe(`Skipped ${skippedIds.length} non-rule boilerplate clauses. Reading ${keptIds.length} policy clauses.`);
    expect(progressMessages[1]).toBe(`Found ${keptIds.length} clauses. Reading them now.`);
    const readCount = progressMessages
      .map((m) => /^Read (\d+) clauses?\b/.exec(m)?.[1])
      .filter(Boolean)
      .reduce((sum, n) => sum + Number(n), 0);
    expect(readCount).toBe(keptIds.length);
  });
});
