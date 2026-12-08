import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ok, skasRun,
  type AiCall, type Clause, type ClauseReading, type PolicyModel, type PolicyRule, type Project, type Question, type ReadingChunk,
} from '@civic/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAnswers, readClauses } from '../../services/ai/policyReader.js';

// Replays the AI replies of the SKAS sample run (docs/reviews/2026-12-08-skas-sample-run.md) through the first reading
// and Prepare's answers, with every AI call mocked: code must catch the misread channels the run let through.

vi.mock('../../services/ai/policyReader.js', () => ({ readClauses: vi.fn(), applyAnswers: vi.fn() }));
const mockReadClauses = vi.mocked(readClauses);
const mockApplyAnswers = vi.mocked(applyAnswers);

// config reads CIVIC_DATA_DIR when first imported, so the workflows and store are imported after the env is stubbed.
let runReading: typeof import('./readingWorkflow.js')['runReading'];
let confirmReading: typeof import('./confirmWorkflow.js')['confirmReading'];
let store: typeof import('../../services/projectStore.js');
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-skas-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  runReading = (await import('./readingWorkflow.js')).runReading;
  confirmReading = (await import('./confirmWorkflow.js')).confirmReading;
  store = await import('../../services/projectStore.js');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});
beforeEach(() => {
  mockReadClauses.mockReset();
  mockApplyAnswers.mockReset();
});

const noop = (): void => {};

/** Builds a priced AI call for a fake reply. */
function fakeCall(purpose: string): AiCall {
  return { id: `ai-${Math.random()}`, purpose, modelId: 'test-model', inputTokens: 100, outputTokens: 50, latencyMs: 1, costUsd: 0.001, output: null, at: '2026-12-08T00:00:00.000Z' };
}

/** A clause's reading over the given rules: one quote per rule, or no rule. */
function readingOf(clauseId: string, rules: PolicyRule[]): ClauseReading {
  const own = rules.filter((rule) => rule.clauseId === clauseId);
  return {
    clauseId, status: own.length > 0 ? 'rule' : 'no_rule', plainSummary: `Clause ${clauseId}.`,
    quotes: [...new Set(own.map((rule) => rule.quote))], ruleIds: own.map((rule) => rule.id),
  };
}

// The Prepare tests below keep the run's stored clauses (clausesV1, split before the nested-list fix, so its clause 3
// holds the income categories and the rates) on purpose: they replay answers the run gave to those stored clauses.
const V1_READINGS: ClauseReading[] = skasRun.clausesV1.map((clause) => readingOf(clause.id, skasRun.rulesV1));

/** Squashes spaces and case, so a quote is found in a clause whatever its line breaks. */
function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Moves each stored rule to the clause of this split whose words hold its quote, as a reader of this split would. */
function rekeyed(chunk: Clause[]): PolicyRule[] {
  return skasRun.rulesV1.flatMap((rule) => {
    const home = chunk.find((clause) => squash(clause.text).includes(squash(rule.quote)));
    return home ? [{ ...rule, clauseId: home.id }] : [];
  });
}

/** The fake reader for the first reading, which re-splits the PDF pages: it answers each chunk with the run's version 1
 * rules, each moved to the clause of the new split that holds its quote. */
async function storedReader(chunk: Clause[]) {
  const rules = rekeyed(chunk);
  const data: ReadingChunk = { readings: chunk.map((clause) => readingOf(clause.id, rules)), rules, questions: [] };
  return ok({ data, call: fakeCall('policy reading') });
}

/** Saves a project whose unconfirmed version 1 holds the given model. */
async function saveProject(model: PolicyModel, number = 1): Promise<Project> {
  const created = await store.createProject('SKAS sample run');
  if (!created.ok) throw new Error(created.error);
  const earlier = number > 1 ? [{ number: 1, model, editedClauseIds: [], confirmedAt: '2026-12-08T00:00:00.000Z' }] : [];
  const project = { ...created.data, versions: [...earlier, { number, model, editedClauseIds: [] }] };
  await store.saveProject(project);
  return project;
}

/** Rules of one clause, by id. */
function idsIn(rules: PolicyRule[], clauseId: string): string[] {
  return rules.filter((rule) => rule.clauseId === clauseId).map((rule) => rule.id);
}

describe('the SKAS sample run, replayed through the channel guard', () => {
  it('first reading: drops the agent step read from the deadline and the redeem step no words give a way to do', async () => {
    mockReadClauses.mockImplementation(async (chunk) => storedReader(chunk));
    const read = await runReading(skasRun.pages, noop, noop);
    if (!read.ok) throw new Error(read.error);
    expect(read.data.rules.find((rule) => rule.kind === 'step' && rule.clauseId === '5')).toBeUndefined();
    expect(idsIn(read.data.rules, '5')).toEqual(['R5c']);
    expect(idsIn(read.data.rules, '4')).toEqual(['R4a']);
    expect(read.data.readings.find((reading) => reading.clauseId === '4')?.status).toBe('unclear');
    expect(read.data.questions.map((question) => question.text)).toContain(
      "Clause 4 doesn't say how people can redeem. Which ways does it allow: the app, a counter, phone, or someone acting for them?",
    );
  });

  it('first reading: splits the pages as the PDF numbers them, so the income categories sit in clause 2, not the rates clause', async () => {
    mockReadClauses.mockImplementation(async (chunk) => storedReader(chunk));
    const read = await runReading(skasRun.pages, noop, noop);
    if (!read.ok) throw new Error(read.error);
    expect(read.data.clauses.map((clause) => clause.text.split('\n')[0])).toEqual([
      '1. POLICY OBJECTIVE', '2. ELIGIBILITY CRITERIA', '3. ASSISTANCE RATES AND DISBURSEMENT SCHEDULE',
      '4. DELIVERY MECHANISM AND REDEMPTION RULES', '5. EXCLUSIONS, EXPIRY, AND GOVERNANCE',
    ]);
    expect(idsIn(read.data.rules, '2')).toEqual(['R2b', 'R3a', 'R3a2', 'R3b', 'R3c']);
    expect(idsIn(read.data.rules, '3')).toEqual([]);
  });

  it('Prepare answers: confirms clause 5 with its deadline only, never the agent step the AI read from it (R5a)', async () => {
    const q4 = skasRun.questionsV1.find((question) => question.clauseId === '5') as Question;
    const model: PolicyModel = {
      family: 'household_cash_aid', clauses: skasRun.clausesV1, readings: V1_READINGS,
      rules: skasRun.rulesV1.filter((rule) => rule.id !== 'R5a'), questions: [{ ...q4, id: 'Q1' }],
    };
    const project = await saveProject(model);
    mockApplyAnswers.mockResolvedValue(ok({ data: skasRun.answersClause5, call: fakeCall('policy answers') }));
    const confirmed = await confirmReading(project.id);
    if (!confirmed.ok) throw new Error(confirmed.error);
    expect(idsIn(confirmed.data.model.rules, '5')).toEqual(['R5c']);
    expect(confirmed.data.model.rules.some((rule) => rule.kind === 'step' && rule.channels.includes('agent') && rule.clauseId === '5')).toBe(false);
  });

  it('Prepare answers: drops the counter-only redeem step from version 2 without refusing the officer\'s answer', async () => {
    const q1 = skasRun.questionsV2[0] as Question;
    const model: PolicyModel = {
      family: 'household_cash_aid', clauses: skasRun.clausesV2, readings: V1_READINGS,
      rules: skasRun.rulesV1.filter((rule) => rule.clauseId !== '4'), questions: [q1],
    };
    const project = await saveProject(model, 2);
    mockApplyAnswers.mockResolvedValue(ok({ data: skasRun.answersClause4V2, call: fakeCall('policy answers') }));
    const confirmed = await confirmReading(project.id);
    if (!confirmed.ok) throw new Error(confirmed.error);
    const rules = confirmed.data.model.rules;
    expect(idsIn(rules, '4')).toEqual(['R4a', 'R4c']);
    // The officer's answer to the acknowledgement question talks about acting on someone's behalf, so it counts there.
    expect(rules.find((rule) => rule.id === 'R4a')).toMatchObject({ channels: ['app', 'counter', 'agent'], proxyAllowed: false });
    expect(confirmed.data.model.readings.find((reading) => reading.clauseId === '4')?.status).toBe('unclear');
  });

  it('Prepare answers: keeps the K-status category, which can only be unknown, and lists it as not modelled instead of asking to reword it', async () => {
    const asked: Question = {
      id: 'Q1', clauseId: '2', text: "We couldn't match our reading of clause 2 to its words. What does it require?",
      answer: { kind: 'clarify', text: 'A Malaysian citizen with a K-status MyKad living in Sarawak, on the STR 2026 list.' },
    };
    const model: PolicyModel = { family: 'household_cash_aid', clauses: skasRun.clausesV1, readings: V1_READINGS, rules: skasRun.rulesV1, questions: [asked] };
    const project = await saveProject(model);
    mockApplyAnswers.mockResolvedValue(ok({ data: skasRun.answersClause2, call: fakeCall('policy answers') }));
    const confirmed = await confirmReading(project.id);
    if (!confirmed.ok) throw new Error(confirmed.error);
    expect(idsIn(confirmed.data.model.rules, '2')).toEqual(['R2a', 'R2b']);
    const reading = confirmed.data.model.readings.find((candidate) => candidate.clauseId === '2');
    expect(reading).toMatchObject({ status: 'rule', ruleIds: ['R2a', 'R2b'] });
    expect(reading?.notModelled).toEqual([skasRun.answersClause2.rules[0]?.quote]);
  });

  it('Prepare answers: keeps clause 2 as citizenship and state conditions everyone must meet, with the MyKad not modelled', async () => {
    const asked: Question = { id: 'Q1', clauseId: '2', text: 'What does clause 2 require?', answer: { kind: 'clarify', text: 'Citizens living in Sarawak.' } };
    const model: PolicyModel = { family: 'household_cash_aid', clauses: skasRun.clausesV1, readings: V1_READINGS, rules: skasRun.rulesV1, questions: [asked] };
    const project = await saveProject(model);
    const [stored, list] = skasRun.answersClause2.rules;
    const r2a = { ...stored, kind: 'eligibility', requiredForAll: true, conditions: [{ field: 'citizenship', op: 'in', values: ['citizen'] }, { field: 'state', op: 'in', values: ['SWK'] }] } as PolicyRule;
    const reading = { ...skasRun.answersClause2.readings[0], notModelled: ['A MyKad bearing the K status (Anak Sarawak)'] } as ClauseReading;
    mockApplyAnswers.mockResolvedValue(ok({ data: { rules: [r2a, list as PolicyRule], readings: [reading] }, call: fakeCall('policy answers') }));
    const confirmed = await confirmReading(project.id);
    if (!confirmed.ok) throw new Error(confirmed.error);
    expect(confirmed.data.model.rules.find((rule) => rule.id === 'R2a')).toMatchObject({ requiredForAll: true, conditions: r2a.kind === 'eligibility' ? r2a.conditions : [] });
    expect(confirmed.data.model.readings.find((candidate) => candidate.clauseId === '2')?.notModelled).toEqual(['A MyKad bearing the K status (Anak Sarawak)']);
  });

  it('Prepare answers: keeps a channel the officer named in answer to the redeem question', async () => {
    const asked: Question = {
      id: 'Q1', clauseId: '4',
      text: "Clause 4 doesn't say how people can redeem. Which ways does it allow: the app, a counter, phone, or someone acting for them?",
      answer: { kind: 'clarify', text: 'Recipients redeem in the SPay Global app at registered merchants.' },
    };
    const model: PolicyModel = {
      family: 'household_cash_aid', clauses: skasRun.clausesV1, readings: V1_READINGS,
      rules: skasRun.rulesV1.filter((rule) => rule.id !== 'R4b'), questions: [asked],
    };
    const project = await saveProject(model);
    const redeem = skasRun.rulesV1.find((rule) => rule.id === 'R4b') as PolicyRule;
    const r4a = skasRun.rulesV1.find((rule) => rule.id === 'R4a') as PolicyRule;
    const reading: ClauseReading = { clauseId: '4', status: 'rule', plainSummary: 'Acknowledge and redeem in the app.', quotes: [], ruleIds: [] };
    mockApplyAnswers.mockResolvedValue(ok({ data: { rules: [r4a, redeem], readings: [reading] }, call: fakeCall('policy answers') }));
    const confirmed = await confirmReading(project.id);
    if (!confirmed.ok) throw new Error(confirmed.error);
    expect(confirmed.data.model.rules.find((rule) => rule.id === 'R4b')).toMatchObject({ channels: ['app'] });
  });
});

describe('a Clarify answer whose step the AI renamed', () => {
  it('still counts for the renamed step of the question\'s clause, so the step is kept, not silently dropped', async () => {
    const clause: Clause = { id: '6', page: 1, text: '6. Credits may only be used for basic food at registered shops.' };
    const asked: Question = {
      id: 'Q1', clauseId: '6',
      text: "Clause 6 doesn't say how people can use credits. Which ways does it allow: the app, a counter, phone, or someone acting for them?",
      answer: { kind: 'clarify', text: 'Credits are spent only through the mobile app.' },
    };
    const model: PolicyModel = { family: 'household_cash_aid', clauses: [clause], readings: [readingOf('6', [])], rules: [], questions: [asked] };
    const project = await saveProject(model);
    const spend: PolicyRule = { id: 'R6', clauseId: '6', quote: 'Credits may only be used for basic food at registered shops', source: 'document', kind: 'step', stepName: 'spend credits', order: 1, channels: ['app'], proxyAllowed: 'unknown' };
    const reading: ClauseReading = { clauseId: '6', status: 'rule', plainSummary: 'Spend credits in the app.', quotes: [], ruleIds: [] };
    mockApplyAnswers.mockResolvedValue(ok({ data: { rules: [spend], readings: [reading] }, call: fakeCall('policy answers') }));
    const confirmed = await confirmReading(project.id);
    if (!confirmed.ok) throw new Error(confirmed.error);
    expect(confirmed.data.model.rules.find((rule) => rule.id === 'R6')).toMatchObject({ channels: ['app'] });
  });
});
