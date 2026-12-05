import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fail, fixtureModel, ok, type AiCall, type Clause, type ClauseReading, type PolicyModel, type PolicyRule, type PolicyVersion,
  type Project, type ReadingChunk,
} from '@civic/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAnswers, readClauses } from '../../services/ai/policyReader.js';

vi.mock('../../services/ai/policyReader.js', () => ({ readClauses: vi.fn(), applyAnswers: vi.fn() }));
const mockReadClauses = vi.mocked(readClauses);
const mockApplyAnswers = vi.mocked(applyAnswers);

// config reads CIVIC_DATA_DIR when first imported, so the routes and store are imported after the env is stubbed.
let routes: typeof import('./policyRoutes.js')['policyRoutes'];
let store: typeof import('../../services/projectStore.js');
let jobs: typeof import('../../services/jobService.js');
let dataDir: string;
let policyPdf: Buffer;
let scannedPdf: Buffer;

/** Reads a fixture file from apps/api/fixtures. */
function readFixture(name: string): Promise<Buffer> {
  return readFile(fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url)));
}

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-policy-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  routes = (await import('./policyRoutes.js')).policyRoutes;
  store = await import('../../services/projectStore.js');
  jobs = await import('../../services/jobService.js');
  policyPdf = await readFixture('skas-2026/policy.pdf');
  scannedPdf = await readFixture('scanned.pdf');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

/** Builds a priced AI call for the fake reader. */
function fakeCall(purpose = 'policy reading'): AiCall {
  return { id: `ai-${Math.random()}`, purpose, modelId: 'test-model', inputTokens: 100, outputTokens: 50, latencyMs: 1, costUsd: 0.001, output: null, at: '2026-12-05T00:00:00.000Z' };
}

/** Builds an honest reading of a chunk: every clause read as having no rule. */
function honestReading(chunk: Clause[]): ReadingChunk {
  return {
    readings: chunk.map((c) => ({ clauseId: c.id, status: 'no_rule', plainSummary: `Clause ${c.id} sets no rule.`, quotes: [], ruleIds: [] })),
    rules: [],
    questions: [{ id: 'x', clauseId: chunk[0]?.id ?? '1', text: 'Is this clause about money?' }],
  };
}

/** Creates a saved project, optionally with an unconfirmed version 1 holding the given model. */
async function makeProject(model?: PolicyModel): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const project = { ...created.data, versions: model ? [{ number: 1, model, editedClauseIds: [] }] : [] };
  await store.saveProject(project);
  return project;
}

/** Loads a saved project or fails the test. */
async function reload(id: string): Promise<Project> {
  const loaded = await store.loadProject(id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.data;
}

/** The Appendix A model with two open questions, Q1 about clause 10 and Q2 about clause 4. */
function modelWithQuestions(): PolicyModel {
  return {
    ...fixtureModel(['app']),
    questions: [
      { id: 'Q1', clauseId: '10', text: 'Can a bedridden recipient acknowledge at a counter?' },
      { id: 'Q2', clauseId: '4', text: 'Is the income limit per household?' },
    ],
  };
}

/** Posts a file as the multipart `file` field. */
async function upload(projectId: string, bytes: Uint8Array, name = 'policy.pdf'): Promise<Response> {
  const form = new FormData();
  form.append('file', new File([bytes], name, { type: 'application/pdf' }));
  return routes.request(`/${projectId}/policy`, { method: 'POST', body: form });
}

/** Sends a JSON PATCH answer to one question. */
async function patchAnswer(projectId: string, questionId: string, body: unknown): Promise<Response> {
  return routes.request(`/${projectId}/questions/${questionId}`, {
    method: 'PATCH', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
  });
}

/** Presses Confirm on the latest version. */
async function confirm(projectId: string): Promise<Response> {
  return routes.request(`/${projectId}/policy/confirm`, { method: 'POST' });
}

/** Waits for a job to finish and returns its last event. */
async function finished(jobId: string) {
  await vi.waitFor(() => expect(jobs.getJob(jobId)?.status).not.toBe('running'), { timeout: 5000 });
  return jobs.getJob(jobId)?.events.at(-1);
}

/** Reads a started job's id from an upload response. */
async function jobIdOf(res: Response): Promise<string> {
  return ((await res.json()) as { jobId: string }).jobId;
}

/** The fake reader that reads every clause honestly. */
const honestReader: typeof readClauses = async (chunk) => ok({ data: honestReading(chunk), call: fakeCall() });

/** Makes the fake reader wait until the returned release function is called, then run the given reader. */
function holdReader(reader: typeof readClauses): () => void {
  let release = (): void => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  mockReadClauses.mockImplementation(async (...args) => { await gate; return reader(...args); });
  return release;
}

/** The AI's answer-rewrite result with no changes. */
function emptyUpdate() {
  return ok({ data: { rules: [], readings: [] }, call: fakeCall('policy answers') });
}

const AUTH_EXPIRED = 'Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.';

describe('POST /:id/policy', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    mockReadClauses.mockReset();
    mockReadClauses.mockImplementation(async (chunk) => ok({ data: honestReading(chunk), call: fakeCall() }));
    logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    return () => { logged.mockRestore(); };
  });

  it('refuses an upload with no file', async () => {
    const project = await makeProject();
    const res = await routes.request(`/${project.id}/policy`, { method: 'POST', body: new FormData() });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Please choose a PDF to upload.' });
  });

  it('refuses a file that is not a PDF', async () => {
    const project = await makeProject();
    const res = await upload(project.id, new TextEncoder().encode('name,income\n'), 'people.csv');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Please upload a PDF.' });
  });

  it('refuses a PDF over 10 MB', async () => {
    const project = await makeProject();
    const big = new Uint8Array(10 * 1024 * 1024 + 1);
    big.set(new TextEncoder().encode('%PDF-1.7\n'));
    const res = await upload(project.id, big);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'This PDF is too large. The limit is 10 MB.' });
  });

  it('refuses a scanned PDF without starting a job or calling the AI', async () => {
    const project = await makeProject();
    const res = await upload(project.id, scannedPdf, 'scan.pdf');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'This PDF looks like a scan. Please upload a PDF with selectable text.' });
    expect(mockReadClauses).not.toHaveBeenCalled();
    expect((await reload(project.id)).versions).toEqual([]);
  });

  it('returns 404 for an unknown project', async () => {
    const res = await upload('p-missing', policyPdf);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'This project no longer exists.' });
  });

  it('reads the PDF into version 1 and reports a summary', async () => {
    const project = await makeProject();
    const res = await upload(project.id, policyPdf);
    const { jobId } = (await res.json()) as { jobId: string };
    expect(await finished(jobId)).toEqual({ type: 'done', data: { clauses: 13, read: 13, questions: 2 } });
    const saved = await reload(project.id);
    expect(saved.pdfName).toBe('policy.pdf');
    expect(saved.versions).toHaveLength(1);
    expect(saved.versions[0]).toMatchObject({ number: 1, editedClauseIds: [] });
    expect(saved.versions[0]?.confirmedAt).toBeUndefined();
    expect(saved.versions[0]?.model.clauses).toHaveLength(13);
    expect(saved.versions[0]?.model.questions.map((q) => q.id)).toEqual(['Q1', 'Q2']);
    expect(saved.aiLog).toHaveLength(2);
  });

  it('replaces an unconfirmed version 1 when the officer uploads again', async () => {
    const project = await makeProject(modelWithQuestions());
    const res = await upload(project.id, policyPdf, 'policy-v2.pdf');
    const { jobId } = (await res.json()) as { jobId: string };
    await finished(jobId);
    const saved = await reload(project.id);
    expect(saved.pdfName).toBe('policy-v2.pdf');
    expect(saved.versions.map((v) => v.number)).toEqual([1]);
    expect(saved.versions[0]?.model.clauses).toHaveLength(13);
  });

  it('refuses a new upload once the reading is confirmed', async () => {
    const project = await makeProject(modelWithQuestions());
    await store.saveProject({ ...project, versions: [{ number: 1, model: modelWithQuestions(), editedClauseIds: [], confirmedAt: '2026-12-05T00:00:00.000Z' }] });
    const res = await upload(project.id, policyPdf);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'This policy is already confirmed. Make changes on the Fix screen.' });
  });

  it('ends the job with the AI error and keeps the policy as it was, logging the spend', async () => {
    const project = await makeProject();
    mockReadClauses.mockImplementation(async (_chunk, _context, onSpend) => {
      onSpend?.(fakeCall('failed attempt'));
      return fail('Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.', 'auth_expired');
    });
    const res = await upload(project.id, policyPdf);
    const { jobId } = (await res.json()) as { jobId: string };
    expect(await finished(jobId)).toEqual({ type: 'failed', kind: 'auth_expired', message: AUTH_EXPIRED });
    const saved = await reload(project.id);
    expect(saved.versions).toEqual([]);
    expect(saved.pdfName).toBeUndefined();
    expect(saved.aiLog.length).toBeGreaterThan(0);
    expect(saved.aiLog.every((call) => call.purpose === 'failed attempt')).toBe(true);
  });
});

describe('PATCH /:id/questions/:qid', () => {
  it('saves a clarify answer', async () => {
    const project = await makeProject(modelWithQuestions());
    const res = await patchAnswer(project.id, 'Q1', { kind: 'clarify', text: '  Yes, at any counter.  ' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 'Q1', answer: { kind: 'clarify', text: 'Yes, at any counter.' } });
    expect((await reload(project.id)).versions[0]?.model.questions[0]?.answer).toEqual({ kind: 'clarify', text: 'Yes, at any counter.' });
  });

  it('refuses an unknown answer kind', async () => {
    const project = await makeProject(modelWithQuestions());
    const res = await patchAnswer(project.id, 'Q1', { kind: 'maybe' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Choose an answer: confirm, clarify or not sure.' });
  });

  it('refuses a clarify answer with no words', async () => {
    const project = await makeProject(modelWithQuestions());
    const res = await patchAnswer(project.id, 'Q1', { kind: 'clarify', text: '   ' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Write what this clause means, then save your answer.' });
  });

  it('returns 404 for an unknown question', async () => {
    const project = await makeProject(modelWithQuestions());
    const res = await patchAnswer(project.id, 'Q9', { kind: 'confirm' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'This question no longer exists.' });
  });

  it('refuses an answer once the version is confirmed', async () => {
    const project = await makeProject(modelWithQuestions());
    await store.saveProject({ ...project, versions: [{ number: 1, model: modelWithQuestions(), editedClauseIds: [], confirmedAt: '2026-12-05T00:00:00.000Z' }] });
    const res = await patchAnswer(project.id, 'Q1', { kind: 'confirm' });
    expect(res.status).toBe(409);
  });
});

describe('POST /:id/policy/confirm', () => {
  beforeEach(() => {
    mockApplyAnswers.mockReset();
    mockApplyAnswers.mockResolvedValue(emptyUpdate());
  });

  it('blocks confirm while a question is unanswered', async () => {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: 'confirm' });
    const res = await confirm(project.id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Answer every question first.' });
    expect((await reload(project.id)).versions[0]?.confirmedAt).toBeUndefined();
  });

  it('confirms without an AI call when every answer is confirm', async () => {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: 'confirm' });
    await patchAnswer(project.id, 'Q2', { kind: 'confirm' });
    const res = await confirm(project.id);
    expect(res.status).toBe(200);
    expect(mockApplyAnswers).not.toHaveBeenCalled();
    const saved = await reload(project.id);
    const version = saved.versions[0];
    expect(version?.confirmedAt).toEqual(expect.any(String));
    expect(version?.model.rules).toEqual(fixtureModel(['app']).rules);
    expect(saved.approvals).toEqual([{ at: version?.confirmedAt, what: 'Confirmed the reading of version 1' }]);
    expect(await res.json()).toMatchObject({ number: 1, confirmedAt: version?.confirmedAt });
  });

  it('applies clarify answers through the AI, replacing the clarified clause, then confirms', async () => {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: 'clarify', text: 'Yes, at any authorised counter too.' });
    await patchAnswer(project.id, 'Q2', { kind: 'confirm' });
    const step = fixtureModel(['app']).rules.find((r) => r.clauseId === '10') as PolicyRule;
    const officerStep = { ...step, channels: ['app', 'counter'], source: 'officer' } as PolicyRule;
    mockApplyAnswers.mockResolvedValue(ok({
      data: { rules: [officerStep], readings: [{ clauseId: '10', status: 'rule', plainSummary: 'Acknowledge in the app or at a counter.', quotes: [], ruleIds: ['R10'] }] },
      call: fakeCall('policy answers'),
    }));
    const res = await confirm(project.id);
    expect(res.status).toBe(200);
    expect(mockApplyAnswers.mock.calls[0]?.[1].map((q) => q.id)).toEqual(['Q1']);
    const saved = await reload(project.id);
    const model = saved.versions[0]?.model;
    expect(model?.rules.map((r) => [r.id, r.source])).toEqual([['R4', 'document'], ['R10', 'officer']]);
    expect(model?.readings.find((r) => r.clauseId === '10')).toMatchObject({ plainSummary: 'Acknowledge in the app or at a counter.', ruleIds: ['R10'] });
    expect(saved.aiLog.map((call) => call.purpose)).toEqual(['policy answers']);
    expect(saved.versions[0]?.confirmedAt).toEqual(expect.any(String));
  });

  it('keeps the version open when the AI cannot apply the answers', async () => {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: 'clarify', text: 'Yes.' });
    await patchAnswer(project.id, 'Q2', { kind: 'confirm' });
    mockApplyAnswers.mockResolvedValue(fail('Amazon Bedrock is busy right now. Wait a minute, then press Resume.', 'throttled'));
    const res = await confirm(project.id);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Amazon Bedrock is busy right now. Wait a minute, then press Resume.' });
    expect((await reload(project.id)).versions[0]?.confirmedAt).toBeUndefined();
  });

  /** Clarifies Q1 (clause 10), confirms Q2, and makes the AI answer with the given rewrite of clause 10. */
  async function confirmWithRewrite(rules: PolicyRule[]): Promise<{ project: Project; res: Response }> {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: 'clarify', text: 'Yes, at any authorised counter too.' });
    await patchAnswer(project.id, 'Q2', { kind: 'confirm' });
    mockApplyAnswers.mockResolvedValue(ok({
      data: { rules, readings: [{ clauseId: '10', status: 'rule', plainSummary: 'Acknowledge in the app or at a counter.', quotes: [], ruleIds: [] }] },
      call: fakeCall('policy answers'),
    }));
    return { project, res: await confirm(project.id) };
  }

  it('refuses to confirm with 422 when the AI rewrite of a clarified clause misquotes it, keeping the answers', async () => {
    const step = fixtureModel(['app']).rules.find((r) => r.clauseId === '10') as PolicyRule;
    const { project, res } = await confirmWithRewrite([{ ...step, quote: 'acknowledge at any counter in Sarawak', source: 'officer' }]);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "We couldn't apply your answer for clause 10. Please reword it and try again." });
    const saved = await reload(project.id);
    expect(saved.versions[0]?.confirmedAt).toBeUndefined();
    expect(saved.versions[0]?.model).toEqual({ ...modelWithQuestions(), questions: saved.versions[0]?.model.questions });
    expect(saved.versions[0]?.model.questions.map((q) => q.answer?.kind)).toEqual(['clarify', 'confirm']);
    expect(saved.aiLog.map((call) => call.purpose)).toEqual(['policy answers']);
    expect(saved.approvals).toEqual([]);
  });

  it('refuses to confirm with 422 when the rewrite of a clarified clause has no valid rule left', async () => {
    const step = fixtureModel(['app']).rules.find((r) => r.clauseId === '10') as PolicyRule;
    const everyone: PolicyRule = { id: 'R10', clauseId: '10', quote: step.quote, source: 'officer', kind: 'eligibility', category: 'Everyone', conditions: [] };
    const { project, res } = await confirmWithRewrite([everyone]);
    expect(res.status).toBe(422);
    expect((await reload(project.id)).versions[0]?.confirmedAt).toBeUndefined();
  });

  it('locks Confirm on a clause marked unclear for a bad quote until its question is answered', async () => {
    mockReadClauses.mockReset();
    mockReadClauses.mockImplementation(async (chunk) => ok({
      data: {
        readings: chunk.map((c) => ({ clauseId: c.id, status: c.id === '4' ? 'rule' : 'no_rule', plainSummary: `Clause ${c.id}.`, quotes: [], ruleIds: [] })),
        rules: chunk.filter((c) => c.id === '4').map((c): PolicyRule => ({
          id: 'R4', clauseId: c.id, quote: 'income below RM9,999', source: 'document', kind: 'eligibility', category: 'Household',
          conditions: [{ field: 'householdIncome', op: '<', value: 9999 }],
        })),
        questions: [],
      },
      call: fakeCall(),
    }));
    const project = await makeProject();
    const { jobId } = (await (await upload(project.id, policyPdf)).json()) as { jobId: string };
    expect(await finished(jobId)).toEqual({ type: 'done', data: { clauses: 13, read: 13, questions: 1 } });
    const questions = (await reload(project.id)).versions[0]?.model.questions;
    expect(questions).toEqual([{ id: 'Q1', clauseId: '4', text: "We couldn't match our reading of clause 4 to its words. What does it require?" }]);
    expect((await confirm(project.id)).status).toBe(409);
    await patchAnswer(project.id, 'Q1', { kind: 'not_sure' });
    expect((await confirm(project.id)).status).toBe(200);
    expect(mockApplyAnswers).toHaveBeenCalledTimes(1);
    const version = (await reload(project.id)).versions[0];
    expect(version?.confirmedAt).toEqual(expect.any(String));
    expect(version?.model.readings.find((r) => r.clauseId === '4')).toMatchObject({ status: 'unclear', ruleIds: [] });
  });

  it('calls the AI once when every answer is not_sure, passing those questions', async () => {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: 'not_sure' });
    await patchAnswer(project.id, 'Q2', { kind: 'not_sure' });
    expect((await confirm(project.id)).status).toBe(200);
    expect(mockApplyAnswers).toHaveBeenCalledTimes(1);
    expect(mockApplyAnswers.mock.calls[0]?.[1].map((q) => q.id)).toEqual(['Q1', 'Q2']);
    expect((await reload(project.id)).versions[0]?.model.rules).toEqual(fixtureModel(['app']).rules);
  });

  it('saves a not_sure rewrite that sets a field to unknown', async () => {
    const base = modelWithQuestions();
    const step = base.rules.find((r) => r.clauseId === '10') as PolicyRule;
    const deadline: PolicyRule = { id: 'R10b', clauseId: '10', quote: step.quote, source: 'document', kind: 'deadline', stepName: 'acknowledge', lateOutcome: 'excluded' };
    const project = await makeProject({ ...base, rules: [...base.rules, deadline] });
    await patchAnswer(project.id, 'Q1', { kind: 'not_sure' });
    await patchAnswer(project.id, 'Q2', { kind: 'confirm' });
    mockApplyAnswers.mockResolvedValue(ok({
      data: {
        rules: [step, { ...deadline, lateOutcome: 'unknown' }],
        readings: [{ clauseId: '10', status: 'rule', plainSummary: 'Acknowledge once in the app; what happens if late is not known.', quotes: [], ruleIds: [] }],
      },
      call: fakeCall('policy answers'),
    }));
    expect((await confirm(project.id)).status).toBe(200);
    expect(mockApplyAnswers.mock.calls[0]?.[1].map((q) => q.id)).toEqual(['Q1']);
    const version = (await reload(project.id)).versions[0];
    expect(version?.model.rules.find((r) => r.id === 'R10b')).toMatchObject({ kind: 'deadline', lateOutcome: 'unknown', source: 'document' });
    expect(version?.model.readings.find((r) => r.clauseId === '10')).toMatchObject({ ruleIds: ['R10', 'R10b'] });
    expect(version?.confirmedAt).toEqual(expect.any(String));
  });

  /** The Appendix A fixture's rule for one clause. */
  function fixtureRule(clauseId: string): PolicyRule {
    return fixtureModel(['app']).rules.find((r) => r.clauseId === clauseId) as PolicyRule;
  }

  /** Answers one question not_sure and the other confirm, makes the AI return the given rewrite, confirms, and returns version 1. */
  async function confirmNotSure(unsure: 'Q1' | 'Q2', rewrite: { rules: PolicyRule[]; readings: ClauseReading[] }): Promise<PolicyVersion | undefined> {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: unsure === 'Q1' ? 'not_sure' : 'confirm' });
    await patchAnswer(project.id, 'Q2', { kind: unsure === 'Q2' ? 'not_sure' : 'confirm' });
    mockApplyAnswers.mockResolvedValue(ok({ data: rewrite, call: fakeCall('policy answers') }));
    expect((await confirm(project.id)).status).toBe(200);
    return (await reload(project.id)).versions[0];
  }

  it('ignores a quote-valid eligibility rule a not_sure rewrite adds, keeping only the field it set to unknown', async () => {
    const step = fixtureRule('10');
    const unsureStep = { ...step, proxyAllowed: 'unknown' } as PolicyRule;
    const everyone: PolicyRule = {
      id: 'R10b', clauseId: '10', quote: step.quote, source: 'document', kind: 'eligibility', category: 'Everyone',
      conditions: [{ field: 'age', op: '>=', value: 0 }],
    };
    const version = await confirmNotSure('Q1', {
      rules: [unsureStep, everyone],
      readings: [{ clauseId: '10', status: 'rule', plainSummary: 'Everyone is covered.', quotes: [step.quote], ruleIds: ['R10', 'R10b'] }],
    });
    expect(version?.model.rules).toEqual([fixtureRule('4'), unsureStep]);
    expect(version?.model.readings.find((r) => r.clauseId === '10')).toMatchObject({ status: 'rule', ruleIds: ['R10'] });
    expect(version?.confirmedAt).toEqual(expect.any(String));
  });

  it('keeps the income limit when a not_sure rewrite changes it', async () => {
    const income = fixtureRule('4');
    const version = await confirmNotSure('Q2', {
      rules: [{ ...income, conditions: [{ field: 'householdIncome', op: '<', value: 9999 }] } as PolicyRule],
      readings: [{ clauseId: '4', status: 'rule', plainSummary: 'Households earning under RM9,999 a month are covered.', quotes: [], ruleIds: ['R4'] }],
    });
    expect(version?.model.rules).toEqual(fixtureModel(['app']).rules);
    expect(version?.model.readings.find((r) => r.clauseId === '4')).toMatchObject({ status: 'rule', ruleIds: ['R4'] });
  });

  it('keeps the rules of a clause a not_sure rewrite reads as no_rule with no rules', async () => {
    const version = await confirmNotSure('Q1', {
      rules: [],
      readings: [{ clauseId: '10', status: 'no_rule', plainSummary: 'This clause sets no rule.', quotes: [], ruleIds: [] }],
    });
    expect(version?.model.rules).toEqual(fixtureModel(['app']).rules);
    expect(version?.model.readings.find((r) => r.clauseId === '10')).toMatchObject({ status: 'rule', ruleIds: ['R10'] });
  });

  it('confirms a not_sure answer on an unread placeholder without 422, leaving the placeholder', async () => {
    const base = modelWithQuestions();
    const placeholder = { clauseId: '4', status: 'unclear' as const, plainSummary: "Couldn't read this clause. Check it yourself.", quotes: [], ruleIds: [] };
    const project = await makeProject({
      ...base,
      rules: base.rules.filter((r) => r.clauseId !== '4'),
      readings: base.readings.map((r) => (r.clauseId === '4' ? placeholder : r)),
    });
    await patchAnswer(project.id, 'Q1', { kind: 'confirm' });
    await patchAnswer(project.id, 'Q2', { kind: 'not_sure' });
    const step = base.rules.find((r) => r.clauseId === '10') as PolicyRule;
    const invented: PolicyRule = { id: 'R4', clauseId: '4', quote: 'monthly gross household income below RM4,670', source: 'document', kind: 'eligibility', category: 'Household', conditions: [{ field: 'householdIncome', op: '<', value: 4670 }] };
    mockApplyAnswers.mockResolvedValue(ok({
      data: { rules: [invented], readings: [{ clauseId: '4', status: 'rule', plainSummary: 'Invented.', quotes: [], ruleIds: ['R4'] }] },
      call: fakeCall('policy answers'),
    }));
    expect((await confirm(project.id)).status).toBe(200);
    const version = (await reload(project.id)).versions[0];
    expect(version?.model.readings.find((r) => r.clauseId === '4')).toEqual(placeholder);
    expect(version?.model.rules).toEqual([step]);
    expect(version?.confirmedAt).toEqual(expect.any(String));
  });

  it('refuses with 409 when an answer changes while the AI rewrites, keeping the new answer and the spend', async () => {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: 'clarify', text: 'Yes, at any authorised counter too.' });
    await patchAnswer(project.id, 'Q2', { kind: 'confirm' });
    const step = fixtureModel(['app']).rules.find((r) => r.clauseId === '10') as PolicyRule;
    mockApplyAnswers.mockImplementation(async () => {
      await patchAnswer(project.id, 'Q1', { kind: 'not_sure' });
      return ok({
        data: { rules: [step], readings: [{ clauseId: '10', status: 'rule', plainSummary: 'Acknowledge once in the app.', quotes: [], ruleIds: ['R10'] }] },
        call: fakeCall('policy answers'),
      });
    });
    const res = await confirm(project.id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'This reading changed while you were confirming. Check it, then press Confirm again.' });
    const saved = await reload(project.id);
    expect(saved.versions[0]?.confirmedAt).toBeUndefined();
    expect(saved.versions[0]?.model.questions[0]?.answer).toEqual({ kind: 'not_sure' });
    expect(saved.aiLog.map((call) => call.purpose)).toEqual(['policy answers']);
    expect(saved.approvals).toEqual([]);
  });
});

describe('while a reading job runs', () => {
  beforeEach(() => {
    mockReadClauses.mockReset();
    mockApplyAnswers.mockReset();
    mockApplyAnswers.mockResolvedValue(emptyUpdate());
  });

  it('refuses a second upload until the first reading ends', async () => {
    const project = await makeProject();
    const release = holdReader(honestReader);
    const first = await upload(project.id, policyPdf);
    const second = await upload(project.id, policyPdf, 'again.pdf');
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: 'This policy is still being read. Wait for it to finish.' });
    release();
    expect(await finished(await jobIdOf(first))).toMatchObject({ type: 'done' });
    const third = await upload(project.id, policyPdf, 'third.pdf');
    expect(third.status).toBe(200);
    expect(await finished(await jobIdOf(third))).toMatchObject({ type: 'done' });
    expect((await reload(project.id)).pdfName).toBe('third.pdf');
  });

  it('keeps an approval made while a re-upload is read; the reading only saves its spend', async () => {
    const project = await makeProject(modelWithQuestions());
    await patchAnswer(project.id, 'Q1', { kind: 'confirm' });
    await patchAnswer(project.id, 'Q2', { kind: 'confirm' });
    const release = holdReader(honestReader);
    const jobId = await jobIdOf(await upload(project.id, policyPdf, 'policy-v2.pdf'));
    expect((await confirm(project.id)).status).toBe(200);
    release();
    expect(await finished(jobId)).toEqual({ type: 'failed', kind: 'conflict', message: 'This policy is already confirmed. Make changes on the Fix screen.' });
    const saved = await reload(project.id);
    expect(saved.versions).toHaveLength(1);
    expect(saved.versions[0]?.confirmedAt).toEqual(expect.any(String));
    expect(saved.versions[0]?.model.clauses).toHaveLength(2);
    expect(saved.approvals).toEqual([{ at: saved.versions[0]?.confirmedAt, what: 'Confirmed the reading of version 1' }]);
    expect(saved.pdfName).toBeUndefined();
    expect(saved.aiLog.map((call) => call.purpose)).toEqual(['policy reading', 'policy reading']);
  });

  it('keeps answers saved while a reading job that then fails was running', async () => {
    const project = await makeProject(modelWithQuestions());
    const release = holdReader(async (_chunk, _context, onSpend) => {
      onSpend?.(fakeCall('failed attempt'));
      return fail(AUTH_EXPIRED, 'auth_expired');
    });
    const jobId = await jobIdOf(await upload(project.id, policyPdf));
    expect((await patchAnswer(project.id, 'Q1', { kind: 'clarify', text: 'Yes, at any counter.' })).status).toBe(200);
    release();
    expect(await finished(jobId)).toEqual({ type: 'failed', kind: 'auth_expired', message: AUTH_EXPIRED });
    const saved = await reload(project.id);
    expect(saved.versions[0]?.model.questions[0]?.answer).toEqual({ kind: 'clarify', text: 'Yes, at any counter.' });
    expect(saved.versions[0]?.model.clauses).toHaveLength(2);
    expect(saved.aiLog.length).toBeGreaterThan(0);
    expect(saved.aiLog.every((call) => call.purpose === 'failed attempt')).toBe(true);
  });
});
