import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_MICROSIM_COUNT, MICROSIM_CAVEAT, fixtureModel, ok, type AiCall, type PolicyVersion, type Population, type Project, type Run } from '@civic/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { simulateCitizens } from '../../services/ai/citizenSimulator.js';
import { proposeEdgeCases } from '../../services/ai/testArchitect.js';
import { followJob, type JobEvent } from '../../services/jobService.js';

vi.mock('../../services/ai/testArchitect.js', () => ({ proposeEdgeCases: vi.fn() }));
vi.mock('../../services/ai/citizenReasoner.js', () => ({ judgeUnknown: vi.fn() }));
vi.mock('../../services/ai/citizenSimulator.js', () => ({ simulateCitizens: vi.fn() }));
const mockArchitect = vi.mocked(proposeEdgeCases);
const mockSim = vi.mocked(simulateCitizens);

// config reads CIVIC_DATA_DIR when first imported, so the app and store are imported after the env is stubbed.
let app: typeof import('../../app.js')['app'];
let store: typeof import('../../services/projectStore.js');
let dataDir: string;
const WEB_ORIGIN = 'http://localhost:5173';
const SWK: Population = { mode: 'public', states: ['SWK'] };
const CALL: AiCall = { id: 'ai-1', purpose: 'test architect', modelId: 'test-model', inputTokens: 1, outputTokens: 1, latencyMs: 1, costUsd: 0.01, output: null, at: '2026-12-05T00:00:00.000Z' };

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-runroutes-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  app = (await import('../../app.js')).app;
  store = await import('../../services/projectStore.js');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});
beforeEach(() => {
  mockArchitect.mockReset();
  mockArchitect.mockResolvedValue(ok({ data: { citizens: [] }, call: CALL }));
  mockSim.mockReset();
  mockSim.mockImplementation(async ({ cases }) => ({
    cases,
    calls: [],
    simulatedCount: cases.length,
    fallbackCount: 0,
  }));
});

/** Builds version 1 of the Appendix A policy, confirmed unless said otherwise. */
function version(confirmed = true): PolicyVersion {
  return { number: 1, model: fixtureModel(['app']), editedClauseIds: [], ...(confirmed ? { confirmedAt: '2026-12-05T00:00:00.000Z' } : {}) };
}

/** Creates a saved project with the given versions and population. */
async function makeProject(versions: PolicyVersion[], population?: Population): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const project: Project = { ...created.data, versions, ...(population ? { population } : {}) };
  await store.saveProject(project);
  return project;
}

/** Starts a test run from the web app. */
async function postRun(projectId: string): Promise<Response> {
  return app.request(`/api/projects/${projectId}/runs`, { method: 'POST', headers: { origin: WEB_ORIGIN } });
}

/** Collects a job's events until it is done or failed. */
async function eventsOf(jobId: string): Promise<JobEvent[]> {
  const events: JobEvent[] = [];
  for await (const event of followJob(jobId)) events.push(event);
  return events;
}

describe('POST /api/projects/:id/runs', () => {
  it('starts a run job whose done event carries the run id', async () => {
    const project = await makeProject([version()], SWK);
    const res = await postRun(project.id);
    expect(res.status).toBe(200);
    const { jobId } = (await res.json()) as { jobId: string };
    const events = await eventsOf(jobId);
    const rounds = events
      .filter((e) => e.type === 'progress' && typeof (e.data as { round?: unknown } | undefined)?.round === 'number')
      .map((e) => (e as { data: { round: number } }).data.round);
    expect(rounds).toEqual([1, 2, 3]);
    expect(events.at(-1)).toEqual({ type: 'done', data: { runId: 'run-1' } });
  });

  it('returns 404 for a project that does not exist', async () => {
    const res = await postRun('p-missing');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'This project no longer exists.' });
  });

  it('asks for a confirmed reading first', async () => {
    const project = await makeProject([version(false)], SWK);
    const res = await postRun(project.id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Confirm the policy reading first.' });
  });

  it('asks who to test first', async () => {
    const project = await makeProject([version()]);
    const res = await postRun(project.id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Choose who to test first.' });
  });

  it('refuses a second run while one is still running', async () => {
    let release = (): void => {};
    mockArchitect.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(ok({ data: { citizens: [] }, call: CALL })); }));
    const project = await makeProject([version()], SWK);
    const first = (await (await postRun(project.id)).json()) as { jobId: string };
    await vi.waitFor(() => expect(mockArchitect).toHaveBeenCalled());
    const second = await postRun(project.id);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: 'A test is already running. Wait for it to finish.' });
    release();
    expect((await eventsOf(first.jobId)).at(-1)).toEqual({ type: 'done', data: { runId: 'run-1' } });
  });

  it('refuses a cross-site request', async () => {
    const project = await makeProject([version()], SWK);
    const res = await app.request(`/api/projects/${project.id}/runs`, { method: 'POST', headers: { origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
  });
});

describe('GET /api/projects/:id/runs/current', () => {
  it("gives the running test run's job, and 404 with its reason once the run has ended", async () => {
    let release = (): void => {};
    mockArchitect.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(ok({ data: { citizens: [] }, call: CALL })); }));
    const project = await makeProject([version()], SWK);
    const { jobId } = (await (await postRun(project.id)).json()) as { jobId: string };
    await vi.waitFor(() => expect(mockArchitect).toHaveBeenCalled());
    const running = await app.request(`/api/projects/${project.id}/runs/current`);
    expect(running.status).toBe(200);
    expect(await running.json()).toEqual({ jobId });
    release();
    await eventsOf(jobId);
    const ended = await app.request(`/api/projects/${project.id}/runs/current`);
    expect(ended.status).toBe(404);
    expect(await ended.json()).toEqual({ error: 'No test is running for this project.' });
  });

  it('gives 404 for a project with no run going', async () => {
    const project = await makeProject([version()], SWK);
    const res = await app.request(`/api/projects/${project.id}/runs/current`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'No test is running for this project.' });
  });
});

describe('GET /api/projects/:id/runs/:runId', () => {
  it('returns the saved run', async () => {
    const project = await makeProject([version()], SWK);
    const { jobId } = (await (await postRun(project.id)).json()) as { jobId: string };
    await eventsOf(jobId);
    const res = await app.request(`/api/projects/${project.id}/runs/run-1`);
    expect(res.status).toBe(200);
    const savedRun = (await res.json()) as Run;
    expect(savedRun).not.toHaveProperty('costUsd');
    expect(savedRun).toMatchObject({ id: 'run-1', status: 'done', stopReason: '3 rounds done' } satisfies Partial<Run>);
    expect(savedRun.populationImpact).toMatchObject({
      sampleSize: DEFAULT_MICROSIM_COUNT,
      statesIncluded: ['SWK'],
      method: 'statistical_microsimulation',
      caveat: MICROSIM_CAVEAT,
    });
  });

  it('keeps saved budget feedback without publishing historical USD amounts', async () => {
    const project = await makeProject([version()], SWK);
    const { jobId } = (await (await postRun(project.id)).json()) as { jobId: string };
    await eventsOf(jobId);
    const loaded = await store.loadProject(project.id);
    if (!loaded.ok) throw new Error(loaded.error);
    const stopReason = 'The AI budget for this app is used up (USD 10.00). Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
    await store.saveProject({
      ...loaded.data,
      runs: loaded.data.runs.map((run) => ({ ...run, status: 'incomplete', stopReason })),
    });

    const res = await app.request(`/api/projects/${project.id}/runs/run-1`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      status: 'incomplete',
      stopReason: 'The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue.',
    });
    expect(body).not.toHaveProperty('costUsd');
    expect(await store.loadProject(project.id)).toMatchObject({
      ok: true, data: { runs: [expect.objectContaining({ stopReason, costUsd: expect.any(Number) })] },
    });
  });

  it('says when the run does not exist', async () => {
    const project = await makeProject([version()], SWK);
    const res = await app.request(`/api/projects/${project.id}/runs/run-9`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'This test run no longer exists.' });
  });
});

describe('POST /api/projects/:id/versions/:v/discover', () => {
  it.each(['0', 'abc', '1.5', '2e0', '-2'])('returns 400 for the version number %s, and starts no job', async (v) => {
    const project = await makeProject([version()], SWK);
    const res = await app.request(`/api/projects/${project.id}/versions/${v}/discover`, { method: 'POST', headers: { origin: WEB_ORIGIN } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid version number.' });
    expect(mockArchitect).not.toHaveBeenCalled();
  });
});
