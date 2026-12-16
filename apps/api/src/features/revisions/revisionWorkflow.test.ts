import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  computeImpactDelta, fail, fixtureCitizens, fixtureModel, generateStratifiedCitizens, groupIssues, ok, runJourney,
  runStatisticalMicrosimulation, skasRun,
  type AiCall, type Channel, type ChangeIntent, type Citizen, type Clause, type FixSuggestion, type Issue, type PolicyModel,
  type PolicyVersion, type Project, type ReadingChunk,
} from '@civic/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rereadClauses } from '../../services/ai/policyReader.js';
import { loadDataPack } from '../../services/dataPackService.js';
import { followJob, type JobEvent } from '../../services/jobService.js';

// A plain factory: importing the real reader would load config before CIVIC_DATA_DIR is stubbed.
vi.mock('../../services/ai/policyReader.js', () => ({ readClauses: vi.fn(), applyAnswers: vi.fn(), rereadClauses: vi.fn() }));
const mockReread = vi.mocked(rereadClauses);

// config reads CIVIC_DATA_DIR when first imported, so the workflows, app and stores are imported after the env is stubbed.
let createVersion: typeof import('./revisionWorkflow.js')['createVersion'];
let retest: typeof import('./retestWorkflow.js')['retest'];
let app: typeof import('../../app.js')['app'];
let store: typeof import('../../services/projectStore.js');
let bedrock: typeof import('../../services/bedrockService.js');
let dataDir: string;

const WEB_ORIGIN = 'http://localhost:5173';
const CONFIRMED_AT = '2026-12-05T00:00:00.000Z';
const KEY = '10:step:channel';
const ADD_ROUTE: ChangeIntent[] = ['add_route'];
const APP_OR_COUNTER = clause10(['app', 'counter']);
const COUNTER_ONLY = clause10(['counter']);
const PICK_INTENT = 'Choose what the change does: add a way to claim, change who is covered, or clarify the wording.';
const NO_DECISION = 'Only a side effect or an intended change needs a decision.';
const noop = (): void => {};

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-revisions-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  createVersion = (await import('./revisionWorkflow.js')).createVersion;
  retest = (await import('./retestWorkflow.js')).retest;
  app = (await import('../../app.js')).app;
  store = await import('../../services/projectStore.js');
  bedrock = await import('../../services/bedrockService.js');
});
afterAll(async () => {
  bedrock.setSendForTests();
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});
beforeEach(() => {
  mockReread.mockReset();
  mockReread.mockImplementation(async (_model, edited) => ok({ data: fixtureReread(edited), call: fakeCall() }));
});

/** Builds a priced AI call for the fake reader. */
function fakeCall(costUsd = 0.002): AiCall {
  return { id: `ai-${Math.random()}`, purpose: 'policy rereading', modelId: 'test-model', inputTokens: 100, outputTokens: 50, latencyMs: 1, costUsd, output: null, at: CONFIRMED_AT };
}

/** Clause 10's wording in the Appendix A policy when its acknowledge step allows the given channels. */
function clause10(channels: Channel[]): string {
  return fixtureModel(channels).clauses.find((clause) => clause.id === '10')?.text ?? '';
}

/** The fake AI reader: reads clause 10 the way the fixture does for the channels its new wording names. */
function fixtureReread(edited: Clause[]): ReadingChunk {
  const text = edited.map((clause) => clause.text).join(' ');
  const channels: Channel[] = [];
  if (text.includes('S Pay Global app')) channels.push('app');
  if (text.includes('authorised counter')) channels.push('counter');
  const model = fixtureModel(channels);
  return { readings: model.readings.filter((r) => r.clauseId === '10'), rules: model.rules.filter((r) => r.clauseId === '10'), questions: [] };
}

/** Builds a confirmed Appendix A version allowing the given channels; after version 1 it adds a route unless told otherwise. */
function version(number: number, channels: Channel[], change: { intent?: ChangeIntent[]; model?: PolicyModel } = {}): PolicyVersion {
  const intent = change.intent ?? (number > 1 ? ADD_ROUTE : []);
  return { number, model: change.model ?? fixtureModel(channels), editedClauseIds: number > 1 ? ['10'] : [], intent, confirmedAt: CONFIRMED_AT };
}

/** Creates a saved project: confirmed version 1 (app only), the citizens, and the issues they find on version 1. */
async function makeProject(extra: Partial<Project> = {}, suite: Citizen[] = fixtureCitizens()): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const model = fixtureModel(['app']);
  const issues = groupIssues({ journeys: suite.map((citizen) => runJourney(model, 1, citizen)), model, version: 1, previous: [] });
  const project: Project = {
    ...created.data, versions: [version(1, ['app'])], population: { mode: 'public', states: ['SWK'] }, suite, issues, ...extra,
  };
  await store.saveProject(project);
  return project;
}

/** Loads a saved project or fails the test. */
async function reload(id: string): Promise<Project> {
  const loaded = await store.loadProject(id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.data;
}

/** Sends a POST from the web app, with a JSON body when one is given. */
async function post(path: string, body?: unknown): Promise<Response> {
  const headers = { origin: WEB_ORIGIN, 'content-type': 'application/json' };
  return app.request(`/api/projects/${path}`, { method: 'POST', headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

/** Confirms the latest version's reading through the policy feature's own endpoint. */
async function confirm(projectId: string): Promise<void> {
  const res = await post(`${projectId}/policy/confirm`);
  expect(res.status).toBe(200);
}

/** Makes a new version whose clause 10 has the given wording, then confirms it. */
async function makeConfirmedVersion(projectId: string, newText: string): Promise<PolicyVersion> {
  const made = await createVersion(projectId, { edits: [{ clauseId: '10', newText }], intents: ADD_ROUTE }, noop);
  if (!made.ok) throw new Error(made.error);
  await confirm(projectId);
  return made.data;
}

/** Collects a job's events until it is done or failed. */
async function eventsOf(jobId: string): Promise<JobEvent[]> {
  const events: JobEvent[] = [];
  for await (const event of followJob(jobId)) events.push(event);
  return events;
}

/** Finds one issue of a project by its key. */
function issueByKey(project: Project, key: string): Issue | undefined {
  return project.issues.find((issue) => issue.key === key);
}

describe('createVersion and retest', () => {
  it('V2 fixes H2, V3 shows H7 as a side effect, without calling the AI on retest', async () => {
    const project = await makeProject();
    const sent = vi.fn();
    bedrock.setSendForTests(sent);
    const v2 = await createVersion(project.id, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], intents: ADD_ROUTE }, noop);
    expect(v2).toMatchObject({ ok: true, data: { number: 2, editedClauseIds: ['10'], intent: ['add_route'] } });
    await confirm(project.id);
    expect(await retest(project.id, 2)).toMatchObject({ ok: true, data: { fromVersion: 1, toVersion: 2, counts: { fixed: 1, side_effect: 0 } } });
    await createVersion(project.id, { edits: [{ clauseId: '10', newText: COUNTER_ONLY }], intents: ADD_ROUTE }, noop);
    await confirm(project.id);
    const r3 = await retest(project.id, 3);
    expect(r3.ok && r3.data.transitions.find((t) => t.citizenId === 'H7')?.kind).toBe('side_effect');
    expect(r3.ok && r3.data.counts.side_effect).toBe(1);
    expect(sent).not.toHaveBeenCalled();
    expect(mockReread).toHaveBeenCalledTimes(2);
    const saved = await reload(project.id);
    expect(saved.retests.map((r) => [r.fromVersion, r.toVersion])).toEqual([[1, 2], [2, 3]]);
    expect(saved.aiLog.map((call) => call.purpose)).toEqual(['policy rereading', 'policy rereading']);
  });

  it('reopens a fixed issue when it comes back', async () => {
    // Without H3, who can neither use the app nor reach a counter, version 2 clears the acknowledge issue.
    const project = await makeProject({}, fixtureCitizens().filter((citizen) => citizen.id !== 'H3'));
    expect(issueByKey(project, KEY)).toMatchObject({ id: 'CZ-001', witnessIds: ['H2'], status: 'new' });
    await makeConfirmedVersion(project.id, APP_OR_COUNTER);
    expect(await retest(project.id, 2)).toMatchObject({ ok: true, data: { counts: { fixed: 1 } } });
    expect(issueByKey(await reload(project.id), KEY)?.witnessIds).toEqual([]);
    const marked = await post(`${project.id}/issues/CZ-001/mark-fixed`);
    expect(marked.status).toBe(200);
    await makeConfirmedVersion(project.id, COUNTER_ONLY);
    expect(await retest(project.id, 3)).toMatchObject({ ok: true });
    const issue = issueByKey(await reload(project.id), KEY);
    expect(issue).toMatchObject({ id: 'CZ-001', status: 'reopened' });
    expect(issue?.witnessIds).toContain('H7');
    expect(issue?.history.at(-1)).toEqual({ version: 3, status: 'reopened' });
  });

  it('makes no Bedrock call at all during a retest', async () => {
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter'])] });
    const sent = vi.fn();
    bedrock.setSendForTests(sent);
    const res = await post(`${project.id}/versions/2/retest`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ fromVersion: 1, toVersion: 2, counts: { fixed: 1 } });
    expect(sent).not.toHaveBeenCalled();
    expect(mockReread).not.toHaveBeenCalled();
    expect((await reload(project.id)).aiLog).toEqual([]);
  });

  it('replays the whole suite on both versions', async () => {
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter'])] });
    const result = await retest(project.id, 2);
    expect(result.ok && result.data.transitions.map((t) => t.citizenId)).toEqual(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7']);
  });

  it('leaves a judgement issue unchanged', async () => {
    const judgement: Issue = {
      id: 'CZ-002', key: '10:judgement:R10|appAccess not_usable|Has someone who can help', kind: 'unclear_rule', severity: 'medium',
      type: 'judgement', title: "Clause 10 can't decide this case: can't use the app", clauseId: '10', witnessIds: ['H2', 'H3'],
      firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }], aiNote: "Can't tell. Clause 10 is silent.",
    };
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter'])] });
    await store.saveProject({ ...project, issues: [...project.issues, judgement] });
    expect(await retest(project.id, 2)).toMatchObject({ ok: true });
    expect((await reload(project.id)).issues.find((issue) => issue.id === 'CZ-002')).toEqual(judgement);
  });

  it('appends a new result for each retest', async () => {
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter'])] });
    await retest(project.id, 2);
    await retest(project.id, 2);
    expect((await reload(project.id)).retests).toHaveLength(2);
  });

  it('computes 10,000-profile microsimulation impactDelta for public suites without calling AI, keeps 100-citizen replay intact, and omits impactDelta in private mode', async () => {
    const pack = await loadDataPack();
    if (!pack.ok) throw new Error(pack.error);
    const stratifiedSuite = generateStratifiedCitizens({
      dataPack: pack.data,
      states: ['SWK'],
      seed: 'retest-stratified-seed',
      version: 1,
      count: 100,
      round: 1,
    });
    const sent = vi.fn();
    bedrock.setSendForTests(sent);

    const v1 = version(1, ['app']);
    const v2 = version(2, ['app', 'counter']);
    const publicProject = await makeProject(
      { versions: [v1, v2] },
      stratifiedSuite,
    );
    const pubResult = await retest(publicProject.id, 2);
    if (!pubResult.ok) throw new Error(pubResult.error);
    expect(sent).not.toHaveBeenCalled();
    expect(mockReread).not.toHaveBeenCalled();
    expect(pubResult.data.transitions).toHaveLength(100);
    const expectedBefore = runStatisticalMicrosimulation({
      model: v1.model,
      dataPack: pack.data,
      states: ['SWK'],
      seed: `${publicProject.id}:microsim`,
      version: 1,
    })!;
    const expectedAfter = runStatisticalMicrosimulation({
      model: v2.model,
      dataPack: pack.data,
      states: ['SWK'],
      seed: `${publicProject.id}:microsim`,
      version: 2,
    })!;
    expect(pubResult.data.impactDelta).toEqual(computeImpactDelta(expectedBefore, expectedAfter, 1, 2));
    expect(pubResult.data.impactDelta!.eligibleHouseholdsDelta).toBeGreaterThan(0);
    expect(pubResult.data.impactDelta!.blockedHouseholdsDelta).toBeLessThan(0);
    expect(pubResult.data.impactDelta!.byStateDelta).toHaveLength(1);
    expect(pubResult.data.impactDelta!.byStateDelta[0]?.state).toBe('SWK');

    // Private CSV mode must NEVER compute or attach impactDelta
    const privateSuite = fixtureCitizens().map((citizen) => ({ ...citizen, origin: 'private_row' as const }));
    const privateProject = await makeProject(
      {
        versions: [version(1, ['app']), version(2, ['app', 'counter'])],
        population: { mode: 'private', fileName: 'list.csv', rowCount: privateSuite.length, mapping: { income: 'householdIncome' } },
      },
      privateSuite,
    );
    const privResult = await retest(privateProject.id, 2);
    if (!privResult.ok) throw new Error(privResult.error);
    expect(privResult.data.impactDelta).toBeUndefined();
    expect(sent).not.toHaveBeenCalled();
  });
});

describe('the new version', () => {
  it('rereads only the edited clauses and keeps every other clause as it was', async () => {
    const project = await makeProject();
    const input = { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], intents: ADD_ROUTE, note: 'Bob has no smartphone.' };
    const made = await createVersion(project.id, input, noop);
    if (!made.ok) throw new Error(made.error);
    const [model, edited] = mockReread.mock.calls[0] ?? [];
    expect(edited).toEqual([{ id: '10', page: 2, text: APP_OR_COUNTER }]);
    expect(model?.clauses.find((clause) => clause.id === '10')?.text).toBe(APP_OR_COUNTER);
    const v1 = fixtureModel(['app']);
    const v2 = made.data.model;
    expect(v2.clauses.find((clause) => clause.id === '4')).toEqual(v1.clauses[0]);
    expect(v2.readings.find((reading) => reading.clauseId === '4')).toEqual(v1.readings[0]);
    expect(v2.rules.filter((rule) => rule.clauseId === '4')).toEqual(v1.rules.filter((rule) => rule.clauseId === '4'));
    expect(v2.rules.find((rule) => rule.clauseId === '10')).toMatchObject({ kind: 'step', channels: ['app', 'counter'], source: 'document' });
    expect(v2.questions).toEqual([]);
    expect(made.data).toMatchObject({ number: 2, editedClauseIds: ['10'], intent: ['add_route'], intentNote: 'Bob has no smartphone.' });
    expect(made.data.confirmedAt).toBeUndefined();
    const saved = await reload(project.id);
    expect(saved.versions.map((v) => v.number)).toEqual([1, 2]);
    expect(saved.versions[0]?.model).toEqual(v1);
  });

  it('keeps rule ids unique without renaming an unchanged clause rule', async () => {
    mockReread.mockImplementation(async (_model, edited) => {
      const chunk = fixtureReread(edited);
      return ok({ data: { ...chunk, rules: chunk.rules.map((rule) => ({ ...rule, id: 'R4' })) }, call: fakeCall() });
    });
    const project = await makeProject();
    const made = await createVersion(project.id, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], intents: ADD_ROUTE }, noop);
    if (!made.ok) throw new Error(made.error);
    expect(made.data.model.rules.map((rule) => [rule.clauseId, rule.id])).toEqual([['4', 'R4'], ['10', 'R4-2']]);
    expect(made.data.model.readings.map((reading) => reading.ruleIds)).toEqual([['R4'], ['R4-2']]);
  });

  it('asks about an edited clause the AI skipped, as the first reading does', async () => {
    mockReread.mockImplementation(async () => ok({ data: { readings: [], rules: [], questions: [] }, call: fakeCall() }));
    const project = await makeProject();
    const made = await createVersion(project.id, { edits: [{ clauseId: '10', newText: COUNTER_ONLY }], intents: ADD_ROUTE }, noop);
    if (!made.ok) throw new Error(made.error);
    expect(made.data.model.readings.find((reading) => reading.clauseId === '10')).toMatchObject({ status: 'unclear', ruleIds: [] });
    expect(made.data.model.rules.map((rule) => rule.id)).toEqual(['R4']);
    expect(made.data.model.questions).toEqual([{ id: 'Q1', clauseId: '10', text: "We couldn't read clause 10. What does it require?" }]);
  });

  it('asks new questions through the same questions and confirm endpoints', async () => {
    mockReread.mockImplementation(async () => ok({
      data: {
        readings: [{ clauseId: '10', status: 'unclear', plainSummary: 'Recipients acknowledge the claim.', quotes: [], ruleIds: [] }],
        rules: [], questions: [{ id: 'x', clauseId: '10', text: 'Which ways can recipients use?', proposedReading: 'Only a counter.' }],
      },
      call: fakeCall(),
    }));
    const project = await makeProject();
    const made = await createVersion(project.id, { edits: [{ clauseId: '10', newText: COUNTER_ONLY }], intents: ADD_ROUTE }, noop);
    expect(made.ok && made.data.model.questions).toEqual([{ id: 'Q1', clauseId: '10', text: 'Which ways can recipients use?', proposedReading: 'Only a counter.' }]);
    const early = await post(`${project.id}/policy/confirm`);
    expect(early.status).toBe(409);
    expect(await early.json()).toEqual({ error: 'Answer every question first.' });
    const headers = { origin: WEB_ORIGIN, 'content-type': 'application/json' };
    const answered = await app.request(`/api/projects/${project.id}/questions/Q1`, { method: 'PATCH', headers, body: JSON.stringify({ kind: 'confirm' }) });
    expect(answered.status).toBe(200);
    await confirm(project.id);
    const saved = await reload(project.id);
    expect(saved.versions[1]).toMatchObject({ number: 2, confirmedAt: expect.any(String) });
    expect(saved.versions[0]?.model.questions).toEqual([]);
    expect(saved.approvals.at(-1)?.what).toBe('Confirmed the reading of version 2');
  });

  it('saves only the AI spend when the reread fails', async () => {
    const spent = fakeCall(0.004);
    mockReread.mockImplementation(async (_model, _edited, onSpend) => {
      onSpend?.(spent);
      return fail('Amazon Bedrock is busy right now. Wait a minute, then press Resume.', 'throttled');
    });
    const project = await makeProject();
    const made = await createVersion(project.id, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], intents: ADD_ROUTE }, noop);
    expect(made).toMatchObject({ ok: false, kind: 'throttled' });
    const saved = await reload(project.id);
    expect(saved.versions).toHaveLength(1);
    expect(saved.aiLog).toEqual([spent]);
  });

  it('runs as a job that ends with the new version number, with the wording and note trimmed', async () => {
    const project = await makeProject();
    const body = { edits: [{ clauseId: '10', newText: `  ${APP_OR_COUNTER}\n` }], intents: ['add_route', 'add_route'], note: '  For Bob.  ' };
    const res = await post(`${project.id}/versions`, body);
    expect(res.status).toBe(200);
    const { jobId } = (await res.json()) as { jobId: string };
    expect((await eventsOf(jobId)).at(-1)).toEqual({ type: 'done', data: { version: 2 } });
    const saved = (await reload(project.id)).versions[1];
    expect(saved?.model.clauses.find((clause) => clause.id === '10')?.text).toBe(APP_OR_COUNTER);
    expect(saved).toMatchObject({ intent: ['add_route'], intentNote: 'For Bob.' });
  });

  it('refuses a second version job while one is being read', async () => {
    let release = (): void => {};
    mockReread.mockImplementation((_model, edited) => new Promise((resolve) => {
      release = () => resolve(ok({ data: fixtureReread(edited), call: fakeCall() }));
    }));
    const project = await makeProject();
    const body = { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], intents: ['add_route'] };
    const first = (await (await post(`${project.id}/versions`, body)).json()) as { jobId: string };
    await vi.waitFor(() => expect(mockReread).toHaveBeenCalled());
    const second = await post(`${project.id}/versions`, body);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: 'A new version is already being read. Wait for it to finish.' });
    release();
    expect((await eventsOf(first.jobId)).at(-1)).toEqual({ type: 'done', data: { version: 2 } });
  });
});

describe('the SKAS sample run, reread after its amendment', () => {
  /** Saves a project whose confirmed version 1 is the run's first reading. */
  async function skasProject(): Promise<Project> {
    const created = await store.createProject('SKAS sample run');
    if (!created.ok) throw new Error(created.error);
    const readings = skasRun.clausesV1.map((clause) => {
      const ruleIds = skasRun.rulesV1.filter((rule) => rule.clauseId === clause.id).map((rule) => rule.id);
      return { clauseId: clause.id, status: ruleIds.length > 0 ? 'rule' as const : 'no_rule' as const, plainSummary: `Clause ${clause.id}.`, quotes: [], ruleIds };
    });
    const model: PolicyModel = { family: 'household_cash_aid', clauses: skasRun.clausesV1, readings, rules: skasRun.rulesV1, questions: [] };
    const project: Project = { ...created.data, versions: [{ number: 1, model, editedClauseIds: [], confirmedAt: CONFIRMED_AT }] };
    await store.saveProject(project);
    return project;
  }

  it('drops the counter-only redeem step and the agent channel no words support, and asks how people redeem', async () => {
    mockReread.mockImplementation(async () => ok({ data: skasRun.rereadV2, call: fakeCall() }));
    const project = await skasProject();
    const edits = skasRun.clausesV2.filter((clause) => clause.id === '4' || clause.id === '5').map((clause) => ({ clauseId: clause.id, newText: clause.text }));
    const made = await createVersion(project.id, { edits, intents: ADD_ROUTE }, noop);
    if (!made.ok) throw new Error(made.error);
    const { rules, readings, questions } = made.data.model;
    expect(rules.filter((rule) => rule.clauseId === '4').map((rule) => rule.id)).toEqual(['R4a', 'R4c']);
    expect(rules.find((rule) => rule.id === 'R4a')).toMatchObject({ channels: ['app', 'counter'], proxyAllowed: 'unknown' });
    expect(readings.find((reading) => reading.clauseId === '4')?.status).toBe('unclear');
    expect(questions.map((question) => question.text)).toContain(
      "Clause 4 doesn't say how people can redeem. Which ways does it allow: the app, a counter, phone, or someone acting for them?",
    );
  });
});

describe('the reread of an amendment that adds a route in a later sentence', () => {
  // The amended clause keeps its first sentence word for word and adds the counter and the proxy after it, in the same
  // item; a second item names a different step with no way to do it.
  const firstSentence = 'Recipients must acknowledge the claim once in the mobile app';
  const amended = `10. HOW TO ACKNOWLEDGE\n1. Acknowledgement: ${firstSentence}. Recipients who cannot use the app may acknowledge\n`
    + 'in person at a service counter. A family member may act on the recipient\'s behalf as a proxy.\n'
    + '2. Spending: Credits may only be spent at registered shops.';

  /** The AI's reread: it quotes only the unchanged first sentence, yet reads the added counter and proxy. */
  function rereadOf(edited: Clause[]): ReadingChunk {
    const rules: ReadingChunk['rules'] = [
      { id: 'R10', clauseId: '10', quote: firstSentence, source: 'document', kind: 'step', stepName: 'acknowledge', order: 1, channels: ['app', 'counter', 'agent'], proxyAllowed: true },
      { id: 'R10b', clauseId: '10', quote: 'Credits may only be spent at registered shops', source: 'document', kind: 'step', stepName: 'spend', order: 2, channels: ['counter'], proxyAllowed: 'unknown' },
    ];
    const readings = edited.map((clause) => ({ clauseId: clause.id, status: 'rule' as const, plainSummary: 'Acknowledge in the app or at a counter.', quotes: [firstSentence], ruleIds: ['R10', 'R10b'] }));
    return { readings, rules, questions: [] };
  }

  it('keeps the counter and the proxy the amendment added, and still strips a counter only another item names', async () => {
    mockReread.mockImplementation(async (_model, edited) => ok({ data: rereadOf(edited), call: fakeCall() }));
    const project = await makeProject();
    const made = await createVersion(project.id, { edits: [{ clauseId: '10', newText: amended }], intents: ADD_ROUTE }, noop);
    if (!made.ok) throw new Error(made.error);
    const rules = made.data.model.rules.filter((rule) => rule.clauseId === '10');
    expect(rules.find((rule) => rule.id === 'R10')).toMatchObject({ channels: ['app', 'counter', 'agent'], proxyAllowed: true });
    expect(rules.map((rule) => rule.id)).toEqual(['R10']);
  });
});

describe('POST /api/projects/:id/versions', () => {
  const edit = { clauseId: '10', newText: APP_OR_COUNTER };
  it.each([
    ['no edits', { edits: [], intents: ['add_route'] }, 'Change at least one clause.'],
    ['a malformed edit', { edits: [{ clauseId: '10' }], intents: ['add_route'] }, 'Give each change a clause number and its new wording.'],
    ['blank wording', { edits: [{ clauseId: '10', newText: '   ' }], intents: ['add_route'] }, 'Write the new wording for clause 10.'],
    ['wording over 4,000 characters', { edits: [{ clauseId: '10', newText: 'x'.repeat(4001) }], intents: ['add_route'] },
      'Keep the new wording for clause 10 to 4,000 characters or fewer.'],
    ['the same clause twice', { edits: [edit, edit], intents: ['add_route'] }, 'Change each clause only once.'],
    ['more than 50 changed clauses', { edits: Array.from({ length: 51 }, (_, i) => ({ clauseId: `${i + 1}`, newText: 'New words.' })), intents: ['add_route'] },
      'Change at most 50 clauses in one version.'],
    ['a clause the policy lacks', { edits: [{ clauseId: '99', newText: 'New words.' }], intents: ['add_route'] }, 'This policy has no clause 99.'],
    ['no intents', { edits: [edit], intents: [] }, PICK_INTENT],
    ['an unknown intent', { edits: [edit], intents: ['rewrite_everything'] }, PICK_INTENT],
    ['a note over 500 characters', { edits: [edit], intents: ['add_route'], note: 'x'.repeat(501) }, 'Keep the note to 500 characters or fewer.'],
  ])('returns 400 for %s', async (_name, body, message) => {
    const project = await makeProject();
    const res = await post(`${project.id}/versions`, body);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: message });
    expect(mockReread).not.toHaveBeenCalled();
  });

  it('accepts wording of exactly 4,000 characters', async () => {
    const project = await makeProject();
    const res = await post(`${project.id}/versions`, { edits: [{ clauseId: '10', newText: 'x'.repeat(4000) }], intents: ['add_route'] });
    expect(res.status).toBe(200);
    await eventsOf(((await res.json()) as { jobId: string }).jobId);
  });

  it('asks for the latest reading to be confirmed first', async () => {
    const project = await makeProject();
    await createVersion(project.id, { edits: [edit], intents: ADD_ROUTE }, noop);
    const res = await post(`${project.id}/versions`, { edits: [edit], intents: ['add_route'] });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Confirm the policy reading first.' });
  });

  it('returns 404 for a project that does not exist', async () => {
    const res = await post('p-missing/versions', { edits: [edit], intents: ['add_route'] });
    expect(res.status).toBe(404);
  });
});

describe('POST /api/projects/:id/versions/:v/retest', () => {
  it.each([
    ['a version that does not exist', [version(1, ['app']), version(2, ['app', 'counter'])], 3],
    ['version 1, which has nothing before it', [version(1, ['app'])], 1],
  ])('asks for a confirmed new reading for %s', async (_name, versions, v) => {
    const project = await makeProject({ versions });
    const res = await post(`${project.id}/versions/${v}/retest`);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Confirm the new reading first.' });
  });

  it('refuses a confirmed version that is not the latest one, and changes nothing', async () => {
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter']), version(3, ['counter'])] });
    expect(await retest(project.id, 3)).toMatchObject({ ok: true });
    const before = await reload(project.id);
    const res = await post(`${project.id}/versions/2/retest`);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Retest the latest confirmed version.' });
    const after = await reload(project.id);
    expect(after.retests).toEqual(before.retests);
    expect(after.issues).toEqual(before.issues);
  });

  it('retests the latest confirmed version while a newer draft is still unconfirmed', async () => {
    const draft = { ...version(3, ['counter']), confirmedAt: undefined };
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter']), draft] });
    const res = await post(`${project.id}/versions/2/retest`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ fromVersion: 1, toVersion: 2 });
  });

  it('asks for the new reading to be confirmed first', async () => {
    const project = await makeProject();
    await createVersion(project.id, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], intents: ADD_ROUTE }, noop);
    const res = await post(`${project.id}/versions/2/retest`);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Confirm the new reading first.' });
  });

  it('asks for a test run first when nobody has been tested', async () => {
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter'])] }, []);
    const res = await post(`${project.id}/versions/2/retest`);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Run the tests first.' });
  });

  it.each(['0', 'abc', '1.5', '2e0', '-2'])('returns 400 for the version number %s, and retests nothing', async (v) => {
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter'])] });
    const res = await post(`${project.id}/versions/${v}/retest`);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid version number.' });
    expect((await reload(project.id)).retests).toEqual([]);
  });
});

describe('POST /api/projects/:id/retests/:index/decide', () => {
  /** Creates a project with versions 1 to 3 confirmed and both retests done: V3 is counter only, so H7 is a side effect. */
  async function retestedProject(): Promise<Project> {
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app', 'counter'])] });
    await retest(project.id, 2);
    const retested = await reload(project.id);
    await store.saveProject({ ...retested, versions: [...retested.versions, version(3, ['counter'])] });
    await retest(project.id, 3);
    return project;
  }

  it('records a decision on a side effect, replaces it when the officer changes their mind, and logs each one', async () => {
    const project = await retestedProject();
    const approved = await post(`${project.id}/retests/1/decide`, { citizenId: 'H7', decision: 'approve' });
    expect(approved.status).toBe(200);
    expect(await approved.json()).toMatchObject({ toVersion: 3, decisions: [{ citizenId: 'H7', decision: 'approve' }] });
    const rejected = await post(`${project.id}/retests/1/decide`, { citizenId: 'H7', decision: 'reject' });
    expect(rejected.status).toBe(200);
    const saved = await reload(project.id);
    expect(saved.retests[1]?.decisions).toEqual([{ citizenId: 'H7', decision: 'reject', at: expect.any(String) }]);
    expect(saved.retests[0]?.decisions).toBeUndefined();
    expect(saved.approvals.map((a) => a.what)).toEqual([
      'Marked the change for H7 (V2 to V3) as intended',
      'Asked to undo the change for H7 (V2 to V3)',
    ]);
  });

  it('records a decision on an intended change', async () => {
    const lowered = fixtureModel(['app']);
    const model = { ...lowered, rules: lowered.rules.map((rule) => (rule.kind === 'eligibility' ? { ...rule, conditions: [{ field: 'householdIncome' as const, op: '<' as const, value: 4500 }] } : rule)) };
    const project = await makeProject({ versions: [version(1, ['app']), version(2, ['app'], { intent: ['change_eligibility'], model })] });
    const result = await retest(project.id, 2);
    expect(result.ok && result.data.transitions.find((t) => t.citizenId === 'H1')?.kind).toBe('intended_change');
    const res = await post(`${project.id}/retests/0/decide`, { citizenId: 'H1', decision: 'approve' });
    expect(res.status).toBe(200);
    expect((await reload(project.id)).approvals.at(-1)?.what).toBe('Marked the change for H1 (V1 to V2) as intended');
  });

  it.each([
    ['a citizen whose outcome still works', 'H1'],
    ['a citizen this retest never replayed', 'CZ-NOBODY'],
  ])('refuses %s', async (_name, citizenId) => {
    const project = await retestedProject();
    const res = await post(`${project.id}/retests/1/decide`, { citizenId, decision: 'approve' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: NO_DECISION });
    expect((await reload(project.id)).approvals).toEqual([]);
  });

  it('returns 404 for a retest that does not exist', async () => {
    const project = await retestedProject();
    const res = await post(`${project.id}/retests/2/decide`, { citizenId: 'H7', decision: 'approve' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'This retest no longer exists.' });
  });

  it.each(['-1', 'abc', '1.5', '1e0'])('returns 400 for the retest number %s', async (index) => {
    const project = await retestedProject();
    const res = await post(`${project.id}/retests/${index}/decide`, { citizenId: 'H7', decision: 'approve' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid retest number.' });
    expect((await reload(project.id)).approvals).toEqual([]);
  });

  it('returns 400 for a decision it does not know', async () => {
    const project = await retestedProject();
    const res = await post(`${project.id}/retests/1/decide`, { citizenId: 'H7', decision: 'maybe' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Choose "This is intended" or "Undo this change" for one person.' });
  });
});

describe('the "Suggested by AI" label', () => {
  /** The AI's stored fix for the acknowledge issue, word for word the version 2 wording. */
  const suggestion: FixSuggestion = {
    issueId: 'CZ-001', clauseId: '10', newText: APP_OR_COUNTER, expectedEffect: 'People without the app can use a counter.',
    tradeoff: 'Counters need staff.', suggestedIntents: ['add_route'], at: CONFIRMED_AT,
  };

  it('marks a version when every edit is the stored AI suggestion word for word', async () => {
    const project = await makeProject({ fixSuggestions: [suggestion] });
    const made = await createVersion(project.id, { edits: [{ clauseId: '10', newText: APP_OR_COUNTER }], intents: ADD_ROUTE, suggestionIssueId: 'CZ-001' }, noop);
    expect(made).toMatchObject({ ok: true, data: { aiSuggested: true } });
    expect((await reload(project.id)).versions[1]?.aiSuggested).toBe(true);
  });

  it('never marks a version where the officer typed one of the edits', async () => {
    const project = await makeProject({ fixSuggestions: [suggestion] });
    const typed = { clauseId: '4', newText: 'Category 1 Household: a household with a monthly gross household income below RM5,000 receives RM1,100.' };
    const edits = [{ clauseId: '10', newText: APP_OR_COUNTER }, typed];
    const made = await createVersion(project.id, { edits, intents: ADD_ROUTE, suggestionIssueId: 'CZ-001' }, noop);
    if (!made.ok) throw new Error(made.error);
    expect(made.data.editedClauseIds).toEqual(['10', '4']);
    expect(made.data.aiSuggested).toBeUndefined();
    expect((await reload(project.id)).versions[1]).not.toHaveProperty('aiSuggested');
  });

  it.each([
    ['typed with no suggestion named', undefined, APP_OR_COUNTER],
    ['typed over the suggestion', 'CZ-001', `${APP_OR_COUNTER} Staff help anyone who asks.`],
  ])('never marks wording %s as AI-written', async (_name, suggestionIssueId, newText) => {
    const project = await makeProject({ fixSuggestions: [suggestion] });
    const input = { edits: [{ clauseId: '10', newText }], intents: ADD_ROUTE, ...(suggestionIssueId ? { suggestionIssueId } : {}) };
    const made = await createVersion(project.id, input, noop);
    if (!made.ok) throw new Error(made.error);
    expect(made.data.aiSuggested).toBeUndefined();
    expect((await reload(project.id)).versions[1]).not.toHaveProperty('aiSuggested');
  });
});
