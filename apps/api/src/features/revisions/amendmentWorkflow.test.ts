import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  fixtureCitizens, fixtureModel, groupIssues, ok, runJourney, runStatisticalMicrosimulation,
  type AiCall, type Channel, type Clause, type Project, type ReadingChunk,
} from '@civic/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { proposeAmendments, type AmendmentPlan } from '../../services/ai/amendmentProposer.js';
import { rereadClauses } from '../../services/ai/policyReader.js';
import { loadDataPack } from '../../services/dataPackService.js';
import { followJob, type JobEvent } from '../../services/jobService.js';

// Plain factories: importing the real AI services would load config before CIVIC_DATA_DIR is stubbed.
vi.mock('../../services/ai/policyReader.js', () => ({ readClauses: vi.fn(), applyAnswers: vi.fn(), rereadClauses: vi.fn() }));
vi.mock('../../services/ai/amendmentProposer.js', () => ({ proposeAmendments: vi.fn() }));
const mockReread = vi.mocked(rereadClauses);
const mockPropose = vi.mocked(proposeAmendments);

let app: typeof import('../../app.js')['app'];
let store: typeof import('../../services/projectStore.js');
let dataDir: string;

const WEB_ORIGIN = 'http://localhost:5173';
const CONFIRMED_AT = '2026-12-05T00:00:00.000Z';
const APP_OR_COUNTER = clause10(['app', 'counter']);

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-amendments-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  app = (await import('../../app.js')).app;
  store = await import('../../services/projectStore.js');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});
beforeEach(() => {
  mockReread.mockReset();
  mockReread.mockImplementation(async (_model, edited) => ok({ data: fixtureReread(edited), call: fakeCall('policy rereading') }));
  mockPropose.mockReset();
  mockPropose.mockImplementation(async () => ok({ data: plan(APP_OR_COUNTER), call: fakeCall('amendment proposal') }));
});

function fakeCall(purpose: string): AiCall {
  return { id: `ai-${Math.random()}`, purpose, modelId: 'test-model', inputTokens: 100, outputTokens: 50, latencyMs: 1, costUsd: 0.003, output: null, at: CONFIRMED_AT };
}

function clause10(channels: Channel[]): string {
  return fixtureModel(channels).clauses.find((clause) => clause.id === '10')?.text ?? '';
}

/** The fake AI reader: reads clause 10 for the channels its new wording names; "unclear" in the text raises a question. */
function fixtureReread(edited: Clause[]): ReadingChunk {
  const text = edited.map((clause) => clause.text).join(' ');
  const channels: Channel[] = [];
  if (text.includes('S Pay Global app')) channels.push('app');
  if (text.includes('authorised counter')) channels.push('counter');
  const model = fixtureModel(channels);
  const questions = text.includes('unclear') ? [{ id: 'Q-new', clauseId: '10', text: 'Which counters?' }] : [];
  return { readings: model.readings.filter((r) => r.clauseId === '10'), rules: model.rules.filter((r) => r.clauseId === '10'), questions };
}

function plan(newText: string): AmendmentPlan {
  const originalText = clause10(['app']);
  return {
    amendments: [{ clauseId: '10', originalText, newText, addressesIssueIds: ['CZ-001'], rationale: 'Adds a counter route.' }],
    intents: ['add_route'], unaddressedIssueIds: [],
  };
}

/** A saved project at confirmed version 1 (app only), public mode, without H3, so a counter route fixes everyone. */
async function makeProject(): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const model = fixtureModel(['app']);
  const suite = fixtureCitizens().filter((citizen) => citizen.id !== 'H3');
  const issues = groupIssues({ journeys: suite.map((citizen) => runJourney(model, 1, citizen)), model, version: 1, previous: [] });
  const project: Project = {
    ...created.data, versions: [{ number: 1, model, editedClauseIds: [], confirmedAt: CONFIRMED_AT }],
    population: { mode: 'public', states: ['SWK'] }, suite, issues,
  };
  await store.saveProject(project);
  return project;
}

async function reload(id: string): Promise<Project> {
  const loaded = await store.loadProject(id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.data;
}

async function post(path: string, body?: unknown): Promise<Response> {
  const headers = { origin: WEB_ORIGIN, 'content-type': 'application/json' };
  return app.request(`/api/projects/${path}`, { method: 'POST', headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

async function eventsOf(jobId: string): Promise<JobEvent[]> {
  const events: JobEvent[] = [];
  for await (const event of followJob(jobId)) events.push(event);
  return events;
}

/** Starts a job through the API and collects its events. */
async function runJob(path: string, body: unknown): Promise<JobEvent[]> {
  const res = await post(path, body);
  expect(res.status).toBe(200);
  const { jobId } = (await res.json()) as { jobId: string };
  return eventsOf(jobId);
}

describe('POST /api/projects/:id/amendments', () => {
  it('drafts coordinated amendments in one AI call and stores them as a draft, never a version', async () => {
    const project = await makeProject();
    const events = await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001', 'CZ-001'] });
    expect(events.at(-1)).toMatchObject({ type: 'done', data: { baseVersion: 1, issueIds: ['CZ-001'], amendments: [{ clauseId: '10' }] } });
    expect(events[0]).toMatchObject({ type: 'progress', message: 'Drafting amendments for 1 issue across 1 clause.' });
    expect(mockPropose).toHaveBeenCalledTimes(1);
    const saved = await reload(project.id);
    expect(saved.versions).toHaveLength(1);
    expect(saved.amendmentDraft).toMatchObject({ baseVersion: 1, intents: ['add_route'] });
    expect(saved.aiLog.map((call) => call.purpose)).toEqual(['amendment proposal']);
  });

  it('gives the AI the latest run\'s evidence when there is one, and none before any run', async () => {
    const project = await makeProject();
    await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001'] });
    expect(mockPropose.mock.calls[0]?.[0]).not.toHaveProperty('evidence');
    const model = fixtureModel(['app']);
    const journeys = project.suite.map((citizen) => runJourney(model, 1, citizen));
    const coverage = {} as Project['runs'][number]['coverage'];
    await store.saveProject({ ...(await reload(project.id)), runs: [{ id: 'r1', version: 1, status: 'done', rounds: 1, journeys, coverage, stopReason: '', startedAt: CONFIRMED_AT, costUsd: 0 }] });
    await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001'] });
    const evidence = mockPropose.mock.calls[1]?.[0].evidence;
    expect(evidence?.get('CZ-001')?.[0]).toBe('Test citizens still affected, by test levels:');
    expect([...(evidence?.values() ?? [])].flat().join('\n')).not.toMatch(/Faridah|Bob|Nurul|Siti|Ravi/);
  });

  it('refuses unknown or fixed issues, and an empty choice', async () => {
    const project = await makeProject();
    expect((await post(`${project.id}/amendments`, { issueIds: ['CZ-404'] })).status).toBe(400);
    expect((await post(`${project.id}/amendments`, { issueIds: [] })).status).toBe(400);
    await store.saveProject({ ...project, issues: project.issues.map((issue) => ({ ...issue, status: 'fixed' as const })) });
    expect((await post(`${project.id}/amendments`, { issueIds: ['CZ-001'] })).status).toBe(400);
    expect(mockPropose).not.toHaveBeenCalled();
  });

  it('waits while a new version still needs its retest', async () => {
    const project = await makeProject();
    await store.saveProject({ ...project, versions: [...project.versions, { number: 2, model: fixtureModel(['app']), editedClauseIds: ['10'] }] });
    expect((await post(`${project.id}/amendments`, { issueIds: ['CZ-001'] })).status).toBe(409);
  });
});

describe('POST /api/projects/:id/amendments/approve', () => {
  it('saves the next version, confirms it and retests it in one job, reporting each real stage in order', async () => {
    const project = await makeProject();
    await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001'] });
    const before = await reload(project.id);
    const events = await runJob(`${project.id}/amendments/approve`, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }] });
    const stages = events.flatMap((event) => (event.type === 'progress' ? [(event.data as { stage: string }).stage] : []));
    expect([...new Set(stages)]).toEqual(['save', 'validate', 'replay', 'issues', 'regressions', 'impact']);
    expect(events.at(-1)).toEqual({ type: 'done', data: { version: 2, needsAnswers: false } });

    const saved = await reload(project.id);
    // Version 1 is an immutable snapshot: approving makes a new version beside it.
    expect(saved.versions[0]).toEqual(before.versions[0]);
    expect(saved.versions[1]).toMatchObject({
      number: 2, editedClauseIds: ['10'], intent: ['add_route'], aiSuggested: true,
      amendments: [{ clauseId: '10', addressesIssueIds: ['CZ-001'], rationale: 'Adds a counter route.', edited: false }],
    });
    expect(saved.versions[1]?.confirmedAt).toBeDefined();
    expect(saved.amendmentDraft).toBeUndefined();
    // One AI call to draft, one to read the amended clause; confirming and retesting call none.
    expect(saved.aiLog.map((call) => call.purpose)).toEqual(['amendment proposal', 'policy rereading']);

    const result = saved.retests.at(-1);
    expect(result).toMatchObject({ fromVersion: 1, toVersion: 2, counts: { fixed: 1, side_effect: 0 } });
    expect(result?.transitions.map((t) => t.citizenId)).toEqual(saved.suite.map((c) => c.id));
    expect(result?.issueOutcomes).toEqual([{ issueId: 'CZ-001', severity: 'critical', verdict: 'fixed', basis: 'barrier_gone', witnessesBefore: 1, witnessesAfter: 0 }]);
    // The issue is fixed by the evidence, with no Mark fixed press.
    expect(saved.issues[0]).toMatchObject({ status: 'fixed', history: [{ version: 1, status: 'new' }, { version: 2, status: 'fixed' }] });
    expect(saved.approvals.map((a) => a.what)).toEqual(['Confirmed the reading of version 2']);
  });

  it('models baseline and after on the same 10,000 synthetic households and weights', async () => {
    const project = await makeProject();
    await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001'] });
    await runJob(`${project.id}/amendments/approve`, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }] });
    const saved = await reload(project.id);
    const pack = await loadDataPack();
    if (!pack.ok) throw new Error(pack.error);
    const expected = (version: number) => runStatisticalMicrosimulation({
      model: saved.versions[version - 1]!.model, dataPack: pack.data, states: ['SWK'], seed: `${project.id}:microsim`, version,
    });
    const impacts = saved.retests.at(-1)?.impacts;
    expect(impacts?.baseline).toEqual({ version: 1, impact: expected(1) });
    expect(impacts?.after).toEqual({ version: 2, impact: expected(2) });
    expect(impacts?.baseline.impact.sampleSize).toBe(10_000);
    expect(impacts?.after.impact.totalHouseholds).toBe(impacts?.baseline.impact.totalHouseholds);
  });

  it('records the officer’s edited wording without the AI label', async () => {
    const project = await makeProject();
    await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001'] });
    const edited = `${APP_OR_COUNTER} Staff help is available.`;
    await runJob(`${project.id}/amendments/approve`, { edits: [{ clauseId: '10', newText: edited }] });
    const saved = await reload(project.id);
    expect(saved.versions[1]?.aiSuggested).toBeUndefined();
    expect(saved.versions[1]?.amendments?.[0]?.edited).toBe(true);
  });

  it('goes straight on to the retest when the amended reading raises a question, recording the AI reading', async () => {
    const project = await makeProject();
    mockPropose.mockImplementation(async () => ok({ data: plan(`${APP_OR_COUNTER} unclear counters`), call: fakeCall('amendment proposal') }));
    await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001'] });
    const events = await runJob(`${project.id}/amendments/approve`, { edits: [{ clauseId: '10', newText: `${APP_OR_COUNTER} unclear counters` }] });
    expect(events.at(-1)).toEqual({ type: 'done', data: { version: 2, needsAnswers: false } });
    const saved = await reload(project.id);
    expect(saved.versions[1]?.confirmedAt).toBeDefined();
    expect(saved.versions[1]?.model.questions.every((question) => question.answer?.kind === 'confirm')).toBe(true);
    expect(saved.approvals.some((line) => line.what.startsWith('Read as (clause 10): '))).toBe(true);
    expect(saved.retests).toHaveLength(1);
  });

  it('refuses a clause that is not in the draft, no amendment at all, and no draft', async () => {
    const project = await makeProject();
    expect((await post(`${project.id}/amendments/approve`, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }] })).status).toBe(409);
    await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001'] });
    expect((await post(`${project.id}/amendments/approve`, { edits: [{ clauseId: '4', newText: 'x' }] })).status).toBe(400);
    expect((await post(`${project.id}/amendments/approve`, { edits: [] })).status).toBe(400);
    expect((await reload(project.id)).versions).toHaveLength(1);
  });

  it('refuses a draft made against an older version', async () => {
    const project = await makeProject();
    await runJob(`${project.id}/amendments`, { issueIds: ['CZ-001'] });
    const saved = await reload(project.id);
    await store.saveProject({ ...saved, amendmentDraft: { ...saved.amendmentDraft!, baseVersion: 0 } });
    expect((await post(`${project.id}/amendments/approve`, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }] })).status).toBe(409);
  });
});

describe('POST /api/projects/:id/amendments/approve with the officer’s own wording', () => {
  it('makes the next version without a draft, with the base version’s intents, its open targeted issues, and the officer’s own reason', async () => {
    const project = await makeProject();
    // CZ-404 is no open issue of the project, so the officer's version no longer claims it; the AI's reason stays behind.
    const amendments = [{ clauseId: '10', addressesIssueIds: ['CZ-001', 'CZ-404'], rationale: 'Adds a counter route.', edited: false }];
    const base = { ...project.versions[0]!, intent: ['change_eligibility' as const], amendments };
    await store.saveProject({ ...project, versions: [base] });
    const events = await runJob(`${project.id}/amendments/approve`, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], officer: true });
    expect(events.at(-1)).toEqual({ type: 'done', data: { version: 2, needsAnswers: false } });
    expect(mockPropose).not.toHaveBeenCalled();
    const saved = await reload(project.id);
    expect(saved.versions[1]?.model.clauses.find((clause) => clause.id === '10')?.text).toBe(APP_OR_COUNTER);
    expect(saved.versions[1]).toMatchObject({
      number: 2, intent: ['change_eligibility'],
      amendments: [{ clauseId: '10', addressesIssueIds: ['CZ-001'], rationale: 'Edited by the officer.', edited: true }],
    });
    expect(saved.versions[1]?.aiSuggested).toBeFalsy();
    expect(saved.retests.at(-1)).toMatchObject({ fromVersion: 1, toVersion: 2 });
  });

  it('records a clause the base version did not amend as edited by the officer, adding a route by default', async () => {
    const project = await makeProject();
    await runJob(`${project.id}/amendments/approve`, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], officer: true });
    const saved = await reload(project.id);
    expect(saved.versions[1]).toMatchObject({
      intent: ['add_route'], amendments: [{ clauseId: '10', addressesIssueIds: [], rationale: 'Edited by the officer.', edited: true }],
    });
    expect(saved.versions[1]?.aiSuggested).toBeFalsy();
  });

  it('refuses while the latest version waits for its retest, an unknown clause, unchanged wording, and no edits', async () => {
    const project = await makeProject();
    const approve = (edits: unknown) => post(`${project.id}/amendments/approve`, { edits, officer: true });
    expect((await approve([{ clauseId: '404', newText: 'New wording.' }])).status).toBe(400);
    expect((await approve([{ clauseId: '10', newText: ` ${clause10(['app'])} ` }])).status).toBe(400);
    expect((await approve([])).status).toBe(400);
    const waiting = { number: 2, model: fixtureModel(['app']), editedClauseIds: ['10'], confirmedAt: CONFIRMED_AT };
    await store.saveProject({ ...project, versions: [...project.versions, waiting] });
    expect((await approve([{ clauseId: '10', newText: APP_OR_COUNTER }])).status).toBe(409);
    expect((await reload(project.id)).versions).toHaveLength(2);
  });
});
