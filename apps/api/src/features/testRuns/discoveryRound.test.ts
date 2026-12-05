import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  fail, fixtureCitizens, fixtureModel, groupIssues, ok, runJourney,
  type AiCall, type Channel, type Issue, type PolicyVersion, type Project,
} from '@civic/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { proposeEdgeCases, type ProposedCitizen } from '../../services/ai/testArchitect.js';
import { followJob, type JobEvent } from '../../services/jobService.js';

vi.mock('../../services/ai/testArchitect.js', () => ({ proposeEdgeCases: vi.fn() }));
vi.mock('../../services/ai/citizenReasoner.js', () => ({ judgeUnknown: vi.fn() }));
const mockArchitect = vi.mocked(proposeEdgeCases);

// config reads CIVIC_DATA_DIR when first imported, so the round, app and store are imported after the env is stubbed.
let discoverIssues: typeof import('./discoveryRound.js')['discoverIssues'];
let app: typeof import('../../app.js')['app'];
let store: typeof import('../../services/projectStore.js');
let dataDir: string;

const WEB_ORIGIN = 'http://localhost:5173';
const CONFIRMED_AT = '2026-12-05T00:00:00.000Z';
const KEY = '10:step:acknowledge:channel';
const STILL_RUNNING = 'A test is already running. Wait for it to finish.';
// Version 2 lets people acknowledge in the app or at a counter, so only someone who can do neither is blocked.
const STUCK: ProposedCitizen = { name: 'Architect person 1', story: 'Lives far upriver.', levels: { incomeBand: 'below', appAccess: 'not_usable', counterReachable: 'false' } };
const FINE: ProposedCitizen = { name: 'Architect person 2', story: 'Lives in town.', levels: { incomeBand: 'below', appAccess: 'usable', counterReachable: 'true' } };
const JUDGEMENT: Issue = {
  id: 'CZ-009', key: '10:judgement:R10|appAccess not_usable|Has someone who can help', kind: 'unclear_rule', severity: 'medium',
  type: 'judgement', title: "Clause 10 can't decide this case: can't use the app", clauseId: '10', witnessIds: ['H2'],
  firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }], aiNote: "Can't tell. Clause 10 is silent.",
};

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-discovery-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  discoverIssues = (await import('./discoveryRound.js')).discoverIssues;
  app = (await import('../../app.js')).app;
  store = await import('../../services/projectStore.js');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});
beforeEach(() => {
  mockArchitect.mockReset();
  mockArchitect.mockResolvedValue(ok({ data: { citizens: [STUCK, FINE] }, call: fakeCall() }));
});

/** Builds a priced AI call for the fake architect. */
function fakeCall(costUsd = 0.01): AiCall {
  return { id: `ai-${Math.random()}`, purpose: 'test architect', modelId: 'test-model', inputTokens: 100, outputTokens: 50, latencyMs: 1, costUsd, output: null, at: CONFIRMED_AT };
}

/** Builds a version of the Appendix A policy whose acknowledge step allows the given channels. */
function version(number: number, channels: Channel[], confirmed = true): PolicyVersion {
  return { number, model: fixtureModel(channels), editedClauseIds: number > 1 ? ['10'] : [], intent: ['add_route'], ...(confirmed ? { confirmedAt: CONFIRMED_AT } : {}) };
}

/** Creates a saved project tested on version 2 (app or counter): the Appendix A citizens, their issues and one judgement issue. */
async function makeProject(versions = [version(1, ['app']), version(2, ['app', 'counter'])], suite = fixtureCitizens()): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const model = fixtureModel(['app', 'counter']);
  const confirmed = groupIssues({ journeys: suite.map((citizen) => runJourney(model, 2, citizen)), model, version: 2, previous: [] });
  const project: Project = { ...created.data, versions, population: { mode: 'public', states: ['SWK'] }, suite, issues: [...confirmed, JUDGEMENT] };
  await store.saveProject(project);
  return project;
}

/** Loads a saved project or fails the test. */
async function reload(id: string): Promise<Project> {
  const loaded = await store.loadProject(id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.data;
}

/** Asks to look for new issues on one version from the web app. */
async function postDiscover(projectId: string, v: number): Promise<Response> {
  return app.request(`/api/projects/${projectId}/versions/${v}/discover`, { method: 'POST', headers: { origin: WEB_ORIGIN } });
}

/** Collects a job's events until it is done or failed. */
async function eventsOf(jobId: string): Promise<JobEvent[]> {
  const events: JobEvent[] = [];
  for await (const event of followJob(jobId)) events.push(event);
  return events;
}

describe('discoverIssues', () => {
  it('adds CZ-D<v> citizens, replays the whole suite on the version and saves a run that looked for new issues', async () => {
    const project = await makeProject();
    const found = await discoverIssues(project.id, 2, new AbortController().signal);
    expect(found).toMatchObject({ ok: true, data: { id: 'run-1', version: 2, status: 'done', rounds: 1, stopReason: 'Looked for new issues' } });
    const saved = await reload(project.id);
    expect(saved.suite.map((citizen) => citizen.id)).toEqual(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'H7', 'CZ-D2-0001', 'CZ-D2-0002']);
    expect(saved.suite.slice(7)).toMatchObject([
      { name: 'Architect person 1', origin: 'architect', createdInVersion: 2 },
      { name: 'Architect person 2', origin: 'architect', createdInVersion: 2 },
    ]);
    expect(saved.runs[0]?.journeys.map((journey) => [journey.citizenId, journey.version])).toHaveLength(9);
    expect(saved.runs[0]?.journeys.every((journey) => journey.version === 2)).toBe(true);
    expect(saved.issues.find((issue) => issue.key === KEY)?.witnessIds).toEqual(['H3', 'CZ-D2-0001']);
    expect(saved.issues.find((issue) => issue.id === 'CZ-009')).toEqual(JUDGEMENT);
    expect(saved.aiLog.map((call) => call.purpose)).toEqual(['test architect']);
    expect(saved.runs[0]?.costUsd).toBeCloseTo(0.01);
  });

  it('asks the architect once, with the version, live issues and the suite counted by levels', async () => {
    const project = await makeProject();
    await discoverIssues(project.id, 2, new AbortController().signal);
    expect(mockArchitect).toHaveBeenCalledTimes(1);
    const input = mockArchitect.mock.calls[0]?.[0];
    expect(input?.model).toEqual(fixtureModel(['app', 'counter']));
    expect(input?.factors.map((factor) => factor.key)).toEqual(['incomeBand', 'appAccess', 'counterReachable']);
    expect(input?.issues.map((issue) => issue.key)).toContain(KEY);
    expect(input?.existing.reduce((sum, line) => sum + Number(line.split(' × ')[0]), 0)).toBe(7);
    expect(JSON.stringify(input?.existing)).not.toMatch(/H\d|Faridah|Siti/);
  });

  it('numbers a second round on the same version after the first', async () => {
    const project = await makeProject();
    await discoverIssues(project.id, 2, new AbortController().signal);
    const second = await discoverIssues(project.id, 2, new AbortController().signal);
    expect(second).toMatchObject({ ok: true, data: { id: 'run-2' } });
    expect((await reload(project.id)).suite.slice(-2).map((citizen) => citizen.id)).toEqual(['CZ-D2-0003', 'CZ-D2-0004']);
  });

  it('saves the spend but no run and no citizen when the architect fails', async () => {
    const spent = fakeCall(0.02);
    mockArchitect.mockImplementation(async (_input, onSpend) => {
      onSpend?.(spent);
      return fail('The AI answer did not match the expected format.', 'invalid_output');
    });
    const project = await makeProject();
    const found = await discoverIssues(project.id, 2, new AbortController().signal);
    expect(found).toMatchObject({ ok: false, kind: 'invalid_output' });
    const saved = await reload(project.id);
    expect(saved.runs).toEqual([]);
    expect(saved.suite).toHaveLength(7);
    expect(saved.aiLog).toEqual([spent]);
  });
});

describe('POST /api/projects/:id/versions/:v/discover', () => {
  it('starts a job whose done event carries the run id', async () => {
    const project = await makeProject();
    const res = await postDiscover(project.id, 2);
    expect(res.status).toBe(200);
    const { jobId } = (await res.json()) as { jobId: string };
    expect((await eventsOf(jobId)).at(-1)).toEqual({ type: 'done', data: { runId: 'run-1' } });
  });

  it('refuses a version that is not the latest confirmed one', async () => {
    const project = await makeProject();
    const res = await postDiscover(project.id, 1);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Look for new issues on the latest confirmed version.' });
    expect(mockArchitect).not.toHaveBeenCalled();
  });

  it('refuses a version whose reading is not confirmed yet', async () => {
    const project = await makeProject([version(1, ['app']), version(2, ['app', 'counter']), version(3, ['counter'], false)]);
    const res = await postDiscover(project.id, 3);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Confirm the new reading first.' });
  });

  it('asks for a test run first when nobody has been tested', async () => {
    const project = await makeProject(undefined, []);
    const res = await postDiscover(project.id, 2);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Run the tests first.' });
  });

  it('refuses a test run or a second round while one is going', async () => {
    let release = (): void => {};
    mockArchitect.mockImplementation(() => new Promise((resolve) => {
      release = () => resolve(ok({ data: { citizens: [STUCK] }, call: fakeCall() }));
    }));
    const project = await makeProject();
    const first = (await (await postDiscover(project.id, 2)).json()) as { jobId: string };
    await vi.waitFor(() => expect(mockArchitect).toHaveBeenCalled());
    const again = await postDiscover(project.id, 2);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: STILL_RUNNING });
    const run = await app.request(`/api/projects/${project.id}/runs`, { method: 'POST', headers: { origin: WEB_ORIGIN } });
    expect(run.status).toBe(409);
    expect(await run.json()).toEqual({ error: STILL_RUNNING });
    release();
    expect((await eventsOf(first.jobId)).at(-1)).toEqual({ type: 'done', data: { runId: 'run-1' } });
  });
});
