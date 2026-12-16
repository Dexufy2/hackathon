import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_MICROSIM_COUNT, MICROSIM_CAVEAT, fail, fixtureModel, ok,
  type AiCall, type Citizen, type Journey, type PolicyModel, type Population, type Project, type Run,
} from '@civic/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JobEvent } from '../../services/jobService.js';
import { judgeUnknown } from '../../services/ai/citizenReasoner.js';
import { simulateCitizens } from '../../services/ai/citizenSimulator.js';
import { proposeEdgeCases, type ProposedCitizen } from '../../services/ai/testArchitect.js';

vi.mock('../../services/ai/testArchitect.js', () => ({ proposeEdgeCases: vi.fn() }));
vi.mock('../../services/ai/citizenReasoner.js', () => ({ judgeUnknown: vi.fn() }));
vi.mock('../../services/ai/citizenSimulator.js', () => ({ simulateCitizens: vi.fn() }));
const mockArchitect = vi.mocked(proposeEdgeCases);
const mockJudge = vi.mocked(judgeUnknown);
const mockSim = vi.mocked(simulateCitizens);

// config reads CIVIC_DATA_DIR when first imported, so the loop and stores are imported after the env is stubbed.
let runTest: typeof import('./testRunLoop.js')['runTest'];
let runJob: typeof import('./testRunLoop.js')['runJob'];
let store: typeof import('../../services/projectStore.js');
let uploads: typeof import('../../services/uploadStore.js');
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-testruns-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  ({ runTest, runJob } = await import('./testRunLoop.js'));
  store = await import('../../services/projectStore.js');
  uploads = await import('../../services/uploadStore.js');
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});
beforeEach(() => {
  mockArchitect.mockReset();
  mockJudge.mockReset();
  mockSim.mockReset();
  mockSim.mockImplementation(async ({ cases }) => ({
    cases,
    calls: [],
    simulatedCount: cases.length,
    fallbackCount: 0,
  }));
});

const AUTH_EXPIRED = 'Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.';
const BEDROCK_BUSY = 'Amazon Bedrock is busy right now. Wait a minute, then press Resume.';
const BUDGET_USED_UP = 'The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
const ONLY_SWK: Population = { mode: 'public', states: ['SWK'] };
const STUCK = { incomeBand: 'below', appAccess: 'not_usable', counterReachable: 'false', hasHelper: 'true' };
// Eight rows the rules leave unclear (no app, a helper), each with its own counter, recipient-list and deadline answers.
const DISTINCT_UNCLEAR = ['ya', 'tidak'].flatMap((counter) => ['ya', 'tidak'].flatMap((list) =>
  ['in_window', 'after_deadline'].map((day) => ['3000', 'tidak', counter, 'ya', list, day])));

/** Builds a priced AI call for the fake services. */
function fakeCall(costUsd = 0.01, purpose = 'test architect'): AiCall {
  return { id: `ai-${Math.random()}`, purpose, modelId: 'test-model', inputTokens: 100, outputTokens: 50, latencyMs: 1, costUsd, output: null, at: '2026-12-05T00:00:00.000Z' };
}

/** Wraps proposed citizens as the architect's successful result. */
function proposals(citizens: ProposedCitizen[], costUsd = 0.01) {
  return ok({ data: { citizens }, call: fakeCall(costUsd) });
}

/** Makes one proposed citizen at the given levels. */
function proposed(n: number, levels: Record<string, string>): ProposedCitizen {
  return { name: `Architect person ${n}`, story: `Story number ${n}.`, levels };
}

/** The Appendix A model, but clause 10 doesn't say whether someone else may acknowledge for the recipient. */
function proxyUnclearModel(): PolicyModel {
  const model = fixtureModel(['app']);
  return { ...model, rules: model.rules.map((rule) => (rule.kind === 'step' ? { ...rule, proxyAllowed: 'unknown' as const } : rule)) };
}

/** Creates a saved project with a confirmed version 1 of the model and the given population. */
async function makeProject(model: PolicyModel, population: Population, extra: Partial<Project> = {}): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const project: Project = { ...created.data, versions: [{ number: 1, model, editedClauseIds: [], confirmedAt: '2026-12-05T00:00:00.000Z' }], population, ...extra };
  await store.saveProject(project);
  return project;
}

/** Creates a private-mode project whose uploaded rows have income, app, counter, helper, list and day columns; short rows leave the rest blank. */
async function makePrivateProject(model: PolicyModel, rows: string[][]): Promise<Project> {
  const mapping = {
    income: 'householdIncome', app: 'appAccess', counter: 'counterReachable', helper: 'hasHelper', list: 'onRecipientList', day: 'actsOnDay',
  } as const;
  const project = await makeProject(model, { mode: 'private', fileName: 'people.csv', rowCount: rows.length, mapping });
  await uploads.saveRows(project.id, { fileName: 'people.csv', headers: Object.keys(mapping), rows });
  return project;
}

/** Runs a test to its end and returns the run with every event emitted on the way. */
async function play(project: Project, signal = new AbortController().signal, onEvent?: (e: JobEvent) => void) {
  const events: JobEvent[] = [];
  const result = await runTest(project, (e) => { events.push(e); onEvent?.(e); }, signal);
  if (!result.ok) throw new Error(result.error);
  const progress = events
    .filter((e) => e.type === 'progress' && typeof (e.data as { round?: unknown } | undefined)?.round === 'number')
    .map((e) => (e as { data: ProgressData }).data);
  const simProgress = events.filter((e) => e.type === 'progress' && (e.data as { stage?: unknown } | undefined)?.stage === 'simulating');
  return { run: result.data, events, progress, simProgress };
}

interface ProgressData { round: number; citizensTested: number; issues: { confirmed: number; judgement: number }; coverage: Run['coverage']; situationCells: unknown[] }

/** Makes the judge mock answer every case with the same view at the given cost. */
function judgeAnswers(costUsd = 0.001): void {
  mockJudge.mockResolvedValue(ok({ data: { assessment: 'cannot_tell' as const, reasoning: 'Clause 10 is silent.', clauseIds: ['10'] }, call: fakeCall(costUsd, 'citizen judgement') }));
}

/** Reads the issue ids and keys saved in a project's file right now, without waiting. */
function savedIssueKeys(id: string): Map<string, string> {
  const project = JSON.parse(readFileSync(join(dataDir, 'projects', `${id}.json`), 'utf8')) as Project;
  return new Map(project.issues.map((issue) => [issue.id, issue.key]));
}

/** Loads a saved project or fails the test. */
async function reload(id: string): Promise<Project> {
  const loaded = await store.loadProject(id);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.data;
}

describe('runTest', () => {
  it('round 1 builds 100 seeded OpenDOSM stratified citizens, runs simulation, and computes 10,000-profile statistical microsimulation', async () => {
    mockArchitect.mockResolvedValue(proposals([]));
    const project = await makeProject(fixtureModel(['app']), ONLY_SWK);
    let architectCallsAtRound1 = -1;
    const { run, progress, events } = await play(project, undefined, (e) => {
      if (e.type === 'progress' && (e.data as { round?: number } | undefined)?.round === 1) {
        architectCallsAtRound1 = mockArchitect.mock.calls.length;
      }
    });
    expect(architectCallsAtRound1).toBe(0);
    expect(mockSim).toHaveBeenCalledTimes(1);
    expect(mockSim.mock.calls[0]?.[0].cases).toHaveLength(100);
    expect(progress[0]).toMatchObject({ round: 1, citizensTested: 100, issues: { confirmed: 1, judgement: 0 } });
    expect(progress[0]?.situationCells).toHaveLength(12);
    expect(events.every((e) => e.type !== 'progress' || typeof e.message === 'string')).toBe(true);
    expect(mockArchitect).toHaveBeenCalledTimes(2);
    expect(mockJudge).not.toHaveBeenCalled();
    expect(run).toMatchObject({ id: 'run-1', version: 1, status: 'done', rounds: 3, stopReason: '3 rounds done', costUsd: 0.02 });
    expect(run.populationImpact).toMatchObject({
      sampleSize: DEFAULT_MICROSIM_COUNT,
      statesIncluded: ['SWK'],
      method: 'statistical_microsimulation',
      caveat: MICROSIM_CAVEAT,
    });
    expect(run.populationImpact?.totalHouseholds).toBeGreaterThan(0);
    expect(JSON.stringify(run.populationImpact).length).toBeLessThan(10_000);
    const saved = await reload(project.id);
    expect(saved.runs).toEqual([run]);
    expect(saved.suite).toHaveLength(100);
    expect(saved.suite.length).toBe(run.journeys.length);
    expect(saved.suite.every((c) => c.origin === 'stratified' && c.round === 1 && c.id.startsWith('CZ-SWK-') && c.createdInVersion === 1)).toBe(true);
    expect(saved.issues.map((i) => i.key)).toEqual(['10:step:channel']);
    expect(saved.aiLog).toHaveLength(2);
  });

  it('emits live simulation progress events, keeps 10,000-profile microsimulation unaffected by architect rounds, and computes impactDelta across versions', async () => {
    const simCall = fakeCall(0.0434, 'citizen simulation');
    mockSim.mockImplementation(async ({ cases, onProgress }) => {
      onProgress?.(50, cases.length);
      onProgress?.(100, cases.length);
      return { cases, calls: [simCall], simulatedCount: cases.length, fallbackCount: 0 };
    });
    // Round 2 architect proposes boundary incomeBand='at' citizens so coverage finishes in Round 2.
    mockArchitect.mockResolvedValue(proposals([
      proposed(1, { incomeBand: 'at', appAccess: 'usable', counterReachable: 'true' }),
      proposed(2, { incomeBand: 'at', appAccess: 'not_usable', counterReachable: 'false' }),
    ]));

    // A fixed ID, because it seeds the sample: some random samples need a third round to cover every situation.
    const project = await makeProject(fixtureModel(['app']), ONLY_SWK, { id: 'p-live-progress' });
    const firstRun = await play(project);
    expect(firstRun.simProgress).toEqual([
      { type: 'progress', message: 'Simulating 50 of 100 citizens…', data: { stage: 'simulating', completed: 50, total: 100 } },
      { type: 'progress', message: 'Simulating 100 of 100 citizens…', data: { stage: 'simulating', completed: 100, total: 100 } },
    ]);
    expect(firstRun.run).toMatchObject({ id: 'run-1', version: 1, status: 'done', rounds: 2, stopReason: 'All situations tested' });
    expect(firstRun.run.costUsd).toBeCloseTo(0.0534, 6);
    // Round 2 added 2 architect citizens (suite = 102, journeys = 102), while populationImpact runs 10,000 profiles in memory and never stores them!
    const savedV1 = await reload(project.id);
    expect(savedV1.suite).toHaveLength(102);
    expect(firstRun.run.journeys).toHaveLength(102);
    expect(firstRun.run.populationImpact).toMatchObject({
      sampleSize: DEFAULT_MICROSIM_COUNT,
      method: 'statistical_microsimulation',
      caveat: MICROSIM_CAVEAT,
    });
    expect(firstRun.run.impactDelta).toBeUndefined();

    // Add confirmed Version 2 allowing counter in addition to app, and run again.
    const v2Project: Project = {
      ...savedV1,
      versions: [
        ...savedV1.versions,
        { number: 2, model: fixtureModel(['app', 'counter']), editedClauseIds: ['10'], intent: ['add_route'], confirmedAt: '2026-12-06T00:00:00.000Z' },
      ],
    };
    await store.saveProject(v2Project);
    const secondRun = await play(v2Project);
    expect(secondRun.run.version).toBe(2);
    expect(secondRun.run.journeys).toHaveLength(102);
    expect(secondRun.run.populationImpact).toMatchObject({
      sampleSize: DEFAULT_MICROSIM_COUNT,
      method: 'statistical_microsimulation',
      caveat: MICROSIM_CAVEAT,
    });
    expect(secondRun.run.impactDelta).toBeDefined();
    expect(secondRun.run.impactDelta).toMatchObject({ fromVersion: 1, toVersion: 2 });
    expect(secondRun.run.impactDelta!.eligibleHouseholdsDelta).toBeGreaterThan(0);
    expect(secondRun.run.impactDelta!.blockedHouseholdsDelta).toBeLessThan(0);
  });

  it('never calls simulateCitizens or attaches populationImpact in private CSV mode', async () => {
    mockArchitect.mockResolvedValue(proposals([]));
    const project = await makePrivateProject(fixtureModel(['app']), [['3000', 'ya', 'ya', 'tidak'], ['4100', 'tidak', 'ya', 'tidak']]);
    const { run } = await play(project);
    expect(mockSim).not.toHaveBeenCalled();
    expect(run.populationImpact).toBeUndefined();
    expect(run.impactDelta).toBeUndefined();
  });

  it('never lets the AI mark a fact as from data', async () => {
    const sneaky = { ...proposed(1, { incomeBand: 'below', appAccess: 'not_usable', counterReachable: 'false' }), source: 'data', facts: [{ key: 'householdIncome', value: 100, source: 'data' }] };
    mockArchitect.mockResolvedValue(proposals([sneaky as ProposedCitizen, proposed(2, { incomeBand: 'above', appAccess: 'usable', counterReachable: 'true' })]));
    const project = await makeProject(fixtureModel(['app']), ONLY_SWK);
    await play(project);
    const added = (await reload(project.id)).suite.filter((c) => c.round === 2);
    expect(added.map((c) => c.id)).toEqual(['CZ-R2-0001', 'CZ-R2-0002']);
    expect(added[0]).toMatchObject({ name: 'Architect person 1', story: 'Story number 1.', origin: 'architect', createdInVersion: 1 });
    expect(added[0]).not.toHaveProperty('source');
    for (const citizen of added) expect(citizen.facts.every((f) => f.source === 'assumed')).toBe(true);
    const fact = (c: Citizen | undefined, key: string) => c?.facts.find((f) => f.key === key)?.value;
    expect(fact(added[0], 'householdIncome')).not.toBe(100);
    expect(fact(added[0], 'appAccess')).toBe('not_usable');
    expect(fact(added[0], 'counterReachable')).toBe(false);
  });

  it('ends incomplete and keeps journeys when sign-in expires', async () => {
    mockArchitect.mockResolvedValue(fail(AUTH_EXPIRED, 'auth_expired'));
    const project = await makeProject(fixtureModel(['app']), ONLY_SWK);
    const { run } = await play(project);
    expect(run.status).toBe('incomplete');
    expect(run.stopReason).toContain('aws sso login');
    expect(run.rounds).toBe(1);
    expect(run.stoppedRound).toBe(2);
    expect(run.journeys.length).toBeGreaterThan(0);
    expect((await reload(project.id)).runs[0]).toEqual(run);
  });

  it('ends the round early when Bedrock keeps throttling', async () => {
    mockArchitect.mockResolvedValue(fail(BEDROCK_BUSY, 'throttled'));
    const project = await makeProject(fixtureModel(['app']), ONLY_SWK);
    const { run } = await play(project);
    expect(run).toMatchObject({ status: 'incomplete', stopReason: 'The AI service is busy. Partial results are saved.', rounds: 1 });
    expect(run.journeys.length).toBeGreaterThan(0);
  });

  it('marks the job with the fault when the AI cut the run short, and not when the run finished', async () => {
    const lastEvent = async () => {
      const project = await makeProject(fixtureModel(['app']), ONLY_SWK);
      const events: JobEvent[] = [];
      await runJob(project, (event) => { events.push(event); }, new AbortController().signal);
      return events.at(-1);
    };
    mockArchitect.mockResolvedValue(ok({ data: { citizens: [] }, call: fakeCall() }));
    const finished = await lastEvent();
    expect(finished).toMatchObject({ type: 'done' });
    expect(finished).not.toHaveProperty('fault');
    mockArchitect.mockResolvedValue(fail(BEDROCK_BUSY, 'throttled'));
    expect(await lastEvent()).toEqual({ type: 'done', data: { runId: 'run-1' }, fault: 'throttled' });
  });

  it('ends incomplete with the exact budget message when the AI budget is used up, keeping journeys', async () => {
    mockArchitect.mockResolvedValue(fail(BUDGET_USED_UP, 'budget'));
    const project = await makeProject(fixtureModel(['app']), ONLY_SWK);
    const { run } = await play(project);
    expect(run).toMatchObject({ status: 'incomplete', stopReason: BUDGET_USED_UP, rounds: 1 });
    expect(run.journeys.length).toBeGreaterThan(0);
    expect((await reload(project.id)).runs[0]).toEqual(run);
  });

  it('judges at most 6 distinct unclear cases, at most 3 at a time, as judgement issues with an AI note', async () => {
    mockArchitect.mockResolvedValue(proposals([]));
    const flight = { now: 0, most: 0 };
    mockJudge.mockImplementation(async () => {
      flight.now += 1;
      flight.most = Math.max(flight.most, flight.now);
      await new Promise((resolve) => setTimeout(resolve, 5));
      flight.now -= 1;
      return ok({ data: { assessment: 'likely_route' as const, reasoning: 'A family member may most likely help.', clauseIds: ['10'] }, call: fakeCall(0.001, 'citizen judgement') });
    });
    const project = await makePrivateProject(proxyUnclearModel(), DISTINCT_UNCLEAR);
    const { run, progress } = await play(project);
    expect(mockJudge).toHaveBeenCalledTimes(6);
    expect(flight.most).toBeLessThanOrEqual(3);
    const judgedJourneys = mockJudge.mock.calls.map(([input]) => input.journey);
    expect(judgedJourneys.every((j) => j.unknownCause?.kind === 'policy_unclear')).toBe(true);
    const unclear = run.journeys.filter((j: Journey) => j.unknownCause?.kind === 'policy_unclear');
    expect(unclear).toHaveLength(8);
    expect(judgedJourneys.map((j) => j.citizenId)).toEqual(unclear.slice(0, 6).map((j) => j.citizenId));
    const keys = (await reload(project.id)).issues.filter((i) => i.type === 'judgement').map((i) => i.key);
    expect(new Set(keys).size).toBe(6);
    for (const key of keys) expect(key).not.toMatch(/CZ-|3000|3,000/);
    const saved = await reload(project.id);
    const judgements = saved.issues.filter((i) => i.type === 'judgement');
    expect(judgements).toHaveLength(6);
    expect(judgements[0]).toMatchObject({ kind: 'unclear_rule', severity: 'medium', clauseId: '10', status: 'new', witnessIds: [unclear[0]?.citizenId] });
    expect(judgements[0]?.aiNote).toContain('A family member may most likely help.');
    expect(new Set(saved.issues.map((i) => i.id)).size).toBe(saved.issues.length);
    expect(progress.at(-1)?.issues.judgement).toBe(6);
    expect(saved.aiLog.filter((c) => c.purpose === 'citizen judgement')).toHaveLength(6);
  });

  it('judges 8 identical unclear people once, as one issue with all 8 as witnesses', async () => {
    mockArchitect.mockResolvedValue(proposals([]));
    judgeAnswers();
    const rows = Array.from({ length: 8 }, (_, n) => [String(3000 + n * 10), 'tidak', 'tidak', 'ya']);
    const project = await makePrivateProject(proxyUnclearModel(), rows);
    await play(project);
    expect(mockJudge).toHaveBeenCalledTimes(1);
    const judgements = (await reload(project.id)).issues.filter((i) => i.type === 'judgement');
    expect(judgements).toHaveLength(1);
    expect(judgements[0]?.witnessIds).toEqual(Array.from({ length: 8 }, (_, n) => `CZ-ROW-000${n + 1}`));
  });

  it('leaves people Unclear behind a fact the app cannot check when every later step passes, with no issue and no judgement', async () => {
    mockArchitect.mockResolvedValue(proposals([]));
    judgeAnswers();
    const model = proxyUnclearModel();
    const vehicle = { ...model, rules: model.rules.map((rule) => (rule.kind === 'eligibility' ? { ...rule, unchecked: ['Vehicle ownership'] } : rule)) };
    const rows = Array.from({ length: 8 }, (_, n) => [String(3000 + n * 10), 'ya', 'tidak', 'ya']);
    const project = await makePrivateProject(vehicle, rows);
    const { run } = await play(project);
    expect(run.journeys.length).toBeGreaterThan(0);
    expect(run.journeys.every((j: Journey) => j.outcome === 'unknown' && j.unknownCause?.kind === 'not_checkable' && j.assumed)).toBe(true);
    expect(mockJudge).not.toHaveBeenCalled();
    expect((await reload(project.id)).issues).toEqual([]);
  });

  it('raises a confirmed issue when people assumed to qualify are blocked by a later step', async () => {
    mockArchitect.mockResolvedValue(proposals([]));
    const model = fixtureModel(['app']);
    const vehicle = { ...model, rules: model.rules.map((rule) => (rule.kind === 'eligibility' ? { ...rule, unchecked: ['Vehicle ownership'] } : rule)) };
    const project = await makePrivateProject(vehicle, [['3000', 'tidak', 'tidak', 'tidak'], ['3100', 'ya', 'tidak', 'tidak']]);
    const { run } = await play(project);
    expect(run.journeys.map((j: Journey) => [j.outcome, j.assumed?.ruleId])).toEqual([['blocked', 'R4'], ['unknown', 'R4']]);
    const issues = (await reload(project.id)).issues;
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ key: '10:step:channel', kind: 'no_route', type: 'confirmed', witnessIds: [run.journeys[0]?.citizenId] });
  });

  it('keeps every issue id meaning the same issue when a later round finds a new confirmed issue', async () => {
    mockArchitect.mockResolvedValue(proposals([proposed(1, { ...STUCK, hasHelper: 'false' })]));
    judgeAnswers();
    const project = await makePrivateProject(proxyUnclearModel(), [['3000', 'tidak', 'tidak', 'ya']]);
    let afterRound1 = new Map<string, string>();
    await play(project, undefined, (e) => { if (e.type === 'progress' && (e.data as ProgressData).round === 1) afterRound1 = savedIssueKeys(project.id); });
    const { issues } = await reload(project.id);
    expect(afterRound1.size).toBe(2);
    for (const [id, key] of afterRound1) expect(issues.find((i) => i.id === id)?.key).toBe(key);
    expect(issues.map((i) => [i.type, i.kind]).sort()).toEqual([['confirmed', 'no_route'], ['confirmed', 'unclear_rule'], ['judgement', 'unclear_rule']]);
    expect(new Set(issues.map((i) => i.id)).size).toBe(3);
    expect(new Set(issues.map((i) => i.key)).size).toBe(3);
  });

  it('tests the private rows in round 1 and stops at the cost cap, counting spend reported through onSpend', async () => {
    mockArchitect.mockImplementation(async (_input, onSpend) => {
      onSpend?.(fakeCall(0.7));
      return proposals([], 0.4);
    });
    const project = await makePrivateProject(fixtureModel(['app']), [['3000', 'ya', 'ya', 'tidak'], ['4100', 'tidak', 'ya', 'tidak']]);
    const { run } = await play(project);
    expect(mockArchitect).toHaveBeenCalledTimes(1);
    expect(run).toMatchObject({ status: 'incomplete', stopReason: 'Cost limit reached', rounds: 2 });
    expect(run.costUsd).toBeCloseTo(1.1, 10);
    const saved = await reload(project.id);
    expect(saved.suite.map((c) => [c.id, c.origin, c.createdInVersion])).toEqual([['CZ-ROW-0001', 'private_row', 1], ['CZ-ROW-0002', 'private_row', 1]]);
    expect(saved.aiLog.map((c) => c.costUsd)).toEqual([0.7, 0.4]);
  });

  it('stops judging at the cost cap', async () => {
    mockJudge.mockResolvedValue(ok({ data: { assessment: 'likely_blocked' as const, reasoning: 'No helper rule.', clauseIds: ['10'] }, call: fakeCall(0.6) }));
    const project = await makePrivateProject(proxyUnclearModel(), DISTINCT_UNCLEAR);
    const { run } = await play(project);
    expect(run).toMatchObject({ status: 'incomplete', stopReason: 'Cost limit reached', rounds: 1, stoppedRound: 1 });
    expect(mockJudge.mock.calls.length).toBeLessThan(6);
    expect(mockArchitect).not.toHaveBeenCalled();
  });

  it('records stoppedRound as 1 when judging fails in round 1, and omits stoppedRound on a done run', async () => {
    mockJudge.mockResolvedValue(fail(AUTH_EXPIRED, 'auth_expired'));
    const failedProject = await makePrivateProject(proxyUnclearModel(), DISTINCT_UNCLEAR);
    const { run: failedRun } = await play(failedProject);
    expect(failedRun).toMatchObject({ status: 'incomplete', rounds: 1, stoppedRound: 1 });
    expect((await reload(failedProject.id)).runs[0]).toEqual(failedRun);

    mockArchitect.mockResolvedValue(proposals([]));
    const doneProject = await makeProject(fixtureModel(['app']), ONLY_SWK);
    const { run: doneRun } = await play(doneProject);
    expect(doneRun.status).toBe('done');
    expect(doneRun.stoppedRound).toBeUndefined();
  });

  it('fails with "Upload a CSV file first." when the private rows are gone', async () => {
    const project = await makeProject(fixtureModel(['app']), { mode: 'private', fileName: 'gone.csv', rowCount: 3, mapping: { income: 'householdIncome' } });
    const result = await runTest(project, () => {}, new AbortController().signal);
    expect(result).toMatchObject({ ok: false, error: 'Upload a CSV file first.' });
    expect((await reload(project.id)).runs).toEqual([]);
  });

  it('keeps issue ids across two runs and never drops an officer\'s own citizens', async () => {
    mockArchitect.mockResolvedValue(proposals([]));
    const officer = { id: 'CZ-OFF-001', name: 'Pak Hamid', story: 'Added by the officer.', facts: [], origin: 'officer', round: 0, createdInVersion: 1 } as unknown as Citizen;
    const stale = { ...officer, id: 'OLD-0001', origin: 'pairwise' } as Citizen;
    const project = await makeProject(fixtureModel(['app']), ONLY_SWK, { suite: [officer, stale] });
    await play(project);
    const first = await reload(project.id);
    await play(first);
    const second = await reload(project.id);
    expect(second.runs.map((r) => r.id)).toEqual(['run-1', 'run-2']);
    expect(first.issues.map((i) => i.id)).toEqual(['CZ-001']);
    expect(second.issues.map((i) => [i.id, i.key])).toEqual([['CZ-001', '10:step:channel']]);
    expect(second.suite.filter((c) => c.id === 'CZ-OFF-001')).toHaveLength(1);
    expect(second.suite.some((c) => c.id === 'OLD-0001')).toBe(false);
    expect(second.suite).toHaveLength(first.suite.length);
  });

  it('keeps judgement issue ids, history and first version across two runs, even when the same people get other ids', async () => {
    const stuck = proposed(1, STUCK);
    const counter = proposed(2, { ...STUCK, counterReachable: 'true' });
    mockArchitect.mockResolvedValue(proposals([stuck, counter]));
    judgeAnswers();
    const project = await makeProject(proxyUnclearModel(), ONLY_SWK);
    await play(project);
    const first = await reload(project.id);
    const callsInRun1 = mockJudge.mock.calls.length;
    // Run 2 proposes the same two people in the other order, so each gets the other's citizen id.
    mockArchitect.mockResolvedValue(proposals([counter, stuck]));
    await play(first);
    const second = await reload(project.id);
    const judgements = (p: Project) => p.issues.filter((i) => i.type === 'judgement');
    const lasting = (p: Project) => judgements(p).map(({ id, key, status, history, firstSeenVersion }) => ({ id, key, status, history, firstSeenVersion }));
    const counterOf = (p: Project, id: string) => p.suite.find((c) => c.id === id)?.facts.find((f) => f.key === 'counterReachable')?.value;
    const whoIs = (p: Project) => judgements(p).map((i) => [i.id, [...new Set(i.witnessIds.map((w) => counterOf(p, w)))]]);
    expect(judgements(first).length).toBeGreaterThan(1);
    expect(mockJudge.mock.calls.length).toBe(callsInRun1 * 2);
    expect(lasting(second)).toEqual(lasting(first));
    expect(whoIs(second)).toEqual(whoIs(first));
    expect(judgements(second).map((i) => i.witnessIds)).not.toEqual(judgements(first).map((i) => i.witnessIds));
    expect(judgements(second).every((i) => i.witnessIds.length > 0)).toBe(true);
    expect(new Set(second.issues.map((i) => i.id)).size).toBe(second.issues.length);
  });

  it('stops with "Cancelled" at the next check and keeps every finished journey', async () => {
    mockArchitect.mockResolvedValue(proposals([]));
    const project = await makeProject(fixtureModel(['app']), ONLY_SWK);
    const controller = new AbortController();
    const { run } = await play(project, controller.signal, (e) => { if (e.type === 'progress') controller.abort(); });
    expect(run).toMatchObject({ status: 'incomplete', stopReason: 'Cancelled', rounds: 1 });
    expect(run.journeys.length).toBeGreaterThan(0);
    expect(mockArchitect).not.toHaveBeenCalled();
  });
});
