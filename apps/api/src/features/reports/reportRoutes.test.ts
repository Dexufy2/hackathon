import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import {
  DEFAULT_MICROSIM_COUNT, MICROSIM_CAVEAT, compareVersions, fixtureCitizens, fixtureModel, ok, runJourney, strSara,
  type Citizen, type Fact, type ImpactDelta, type Issue, type PolicyModel, type PolicyVersion, type Population,
  type PopulationImpact, type Project, type Run, type Transition,
} from '@civic/core';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ReportFacts } from '../../services/ai/reportWriter.js';
import { followJob, startJob, type JobEvent } from '../../services/jobService.js';

// The real report writer runs here with only the network call faked, so the prompt it sends can be read.
// config reads CIVIC_DATA_DIR when first imported, so the app, store and Bedrock service are imported after the env is stubbed.
let app: typeof import('../../app.js')['app'];
let store: typeof import('../../services/projectStore.js');
let bedrock: typeof import('../../services/bedrockService.js');
let dataDir: string;

const WEB_ORIGIN = 'http://localhost:5173';
const T0 = '2026-12-05T00:00:00.000Z';
const T2 = '2026-12-05T02:00:00.000Z';
const T3 = '2026-12-05T03:00:00.000Z';
const TITLES = [
  'Summary', 'Policy and versions', 'Who was tested', 'Issues by severity', 'Examples', 'Changes and retest results',
  'What we did not test', 'Limits of the evidence', 'Sign-off record',
];
const SWK: Population = { mode: 'public', states: ['SWK'] };
const SYNTHETIC_LIMIT = 'Every test citizen is synthetic, with a made-up name. None of them is a real person.';
const LIST_LIMIT = "People built from your own list carry the figures from its rows under made-up names. Nobody's real claim was checked.";
const DOSM_LIMIT = 'DOSM income figures come in percentile bins, so every share of households is approximate.';
const AI_LIMIT = 'People the AI proposed are marked Assumed for this test. Their facts do not come from data.';
const UNKNOWN_LIMIT = 'A fact nobody knows is marked Unknown and counted. It is never guessed.';
const RULES_LIMIT = 'Eligibility outcomes come from the rules engine, using the confirmed reading of the policy only. Anything that reading missed was not tested.';
const AI_TEXT = { summary: '  Two issues are still open. Clause 10 still blocks one person.  ', recommendations: [' Add a counter route to clause 10. ', '  '] };

interface Section { title: string; aiWritten: boolean; body: string; list?: string[]; table?: { columns: string[]; rows: string[][] } }
interface ReportBody {
  sections: Section[];
  writtenAt?: string;
  stale: boolean;
  populationImpact?: PopulationImpact;
  impactDelta?: ImpactDelta;
}

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-report-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  app = (await import('../../app.js')).app;
  store = await import('../../services/projectStore.js');
  bedrock = await import('../../services/bedrockService.js');
});
afterEach(() => { bedrock.setSendForTests(); vi.restoreAllMocks(); });
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

/** Builds a Converse reply whose only content is one tool call with the given input. */
function reply(input: unknown): ConverseCommandOutput {
  return {
    output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'tool', input: input as never } }] } },
    stopReason: 'tool_use', usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 }, metrics: { latencyMs: 5 }, $metadata: {},
  };
}

/** The Appendix A model with an extra clause 12 that only defines terms, so it holds no rule. */
function withDefinitions(model: PolicyModel): PolicyModel {
  return {
    ...model,
    clauses: [...model.clauses, { id: '12', page: 3, text: 'In this policy, "household" means everyone living under one roof.' }],
    readings: [...model.readings, { clauseId: '12', status: 'no_rule', plainSummary: 'Defines terms.', quotes: [], ruleIds: [] }],
  };
}

const V1_MODEL = fixtureModel(['app']);
const V2_MODEL = withDefinitions(fixtureModel(['app', 'counter']));

/** Version 1 read from the PDF, and version 2, which adds the counter with the AI's wording, both confirmed. */
function twoVersions(): PolicyVersion[] {
  return [
    { number: 1, model: V1_MODEL, editedClauseIds: [], confirmedAt: T0 },
    {
      number: 2, model: V2_MODEL, intent: ['add_route'], intentNote: 'Counters open on Saturdays too.', editedClauseIds: ['10'],
      aiSuggested: true, confirmedAt: T2,
    },
  ];
}

/** A finished 3-round run on a version, with a hand-set coverage report. */
function makeRun(citizens: Citizen[], model: PolicyModel = V1_MODEL): Run {
  return {
    id: 'run-1', version: 1, status: 'done', rounds: 3, journeys: citizens.map((citizen) => runJourney(model, 1, citizen)),
    coverage: {
      total: 12, covered: 9, noData: 2,
      uncovered: [{ a: { factor: 'incomeBand', level: 'at' }, b: { factor: 'counterReachable', level: 'false' } }],
    },
    stopReason: 'All situations tested', startedAt: T0, costUsd: 0.1,
  };
}

/** Builds an issue: by default the acknowledge issue that still blocks H3 on version 2. */
function makeIssue(over: Partial<Issue> = {}): Issue {
  return {
    id: 'CZ-001', key: '10:step:acknowledge:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
    title: 'No way to complete acknowledge without the app or a counter', clauseId: '10', witnessIds: ['H3'],
    firstSeenVersion: 1, status: 'open', history: [{ version: 1, status: 'new' }, { version: 2, status: 'open' }], ...over,
  };
}

/** The three issues of the tested project: a critical one, a fixed wording one and a judgement one. */
function threeIssues(): Issue[] {
  return [
    makeIssue(),
    makeIssue({ id: 'CZ-002', key: '4:wording', kind: 'wording', severity: 'low', title: 'Clause 4 wording is unclear', clauseId: '4', witnessIds: [], status: 'fixed' }),
    makeIssue({
      id: 'CZ-003', key: '10:judgement:R10', kind: 'unclear_rule', severity: 'medium', type: 'judgement', witnessIds: ['H4'], status: 'new',
      title: "Clause 10 can't decide this case: app access unknown", aiNote: 'The clause is silent on helpers.',
    }),
  ];
}

/** Creates and saves a project with the given fields. */
async function saveProject(extra: Partial<Project>): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const project: Project = { ...created.data, ...extra };
  await store.saveProject(project);
  return project;
}

/** Creates the Appendix A project tested on version 1 in Sarawak and retested on version 2. */
async function makeTestedProject(extra: Partial<Project> = {}): Promise<Project> {
  const suite = fixtureCitizens();
  const retest = compareVersions({
    before: suite.map((citizen) => runJourney(V1_MODEL, 1, citizen)), after: suite.map((citizen) => runJourney(V2_MODEL, 2, citizen)), intents: ['add_route'],
  });
  return saveProject({
    pdfName: 'skas-2026.pdf', versions: twoVersions(), population: SWK, suite, runs: [makeRun(suite)], issues: threeIssues(), retests: [retest],
    approvals: [{ at: T0, what: 'Confirmed the reading of version 1' }, { at: T3, what: 'Marked CZ-002 as fixed' }], ...extra,
  });
}

/** Reads a saved project back from the store. */
async function reload(projectId: string): Promise<Project> {
  const loaded = await store.loadProject(projectId);
  if (!loaded.ok) throw new Error(loaded.error);
  return loaded.data;
}

/** Reads a project's report through the API. */
async function getReport(projectId: string): Promise<ReportBody> {
  const res = await app.request(`/api/projects/${projectId}/report`);
  expect(res.status).toBe(200);
  return (await res.json()) as ReportBody;
}

/** Reads the facts JSON out of the prompt sent to Bedrock. */
function factsSent(input: ConverseCommandInput | undefined): ReportFacts {
  const prompt = input?.messages?.[0]?.content?.[0]?.text ?? '';
  return JSON.parse(prompt.slice(prompt.indexOf('{'), prompt.lastIndexOf('}') + 1)) as ReportFacts;
}

/** Finds one section of a report by its title. */
function sectionOf(report: ReportBody, title: string): Section {
  const section = report.sections.find((candidate) => candidate.title === title);
  if (!section) throw new Error(`No section ${title}`);
  return section;
}

/** Asks for the summary from the web app; with a language, sends it as the JSON body the Report step sends. */
async function postReport(projectId: string, language?: string): Promise<Response> {
  if (language === undefined) return app.request(`/api/projects/${projectId}/report`, { method: 'POST', headers: { origin: WEB_ORIGIN } });
  return app.request(`/api/projects/${projectId}/report`, {
    method: 'POST', headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ language }),
  });
}

/** Collects a job's events until it is done or failed. */
async function eventsOf(jobId: string): Promise<JobEvent[]> {
  const events: JobEvent[] = [];
  for await (const event of followJob(jobId)) events.push(event);
  return events;
}

/** Starts the report job through the API and waits for its last event. */
async function runReport(projectId: string, language?: string): Promise<JobEvent | undefined> {
  const res = await postReport(projectId, language);
  expect(res.status).toBe(200);
  const { jobId } = (await res.json()) as { jobId: string };
  return (await eventsOf(jobId)).at(-1);
}

describe('GET /api/projects/:id/report', () => {
  it('builds every number from project data and marks AI text', async () => {
    const { id } = await makeTestedProject();
    const body = (await (await app.request(`/api/projects/${id}/report`)).json()) as ReportBody;
    expect(body.sections.map((s) => s.title)).toEqual(TITLES);
    expect(body.sections[0]?.aiWritten).toBe(true);
    expect(body.sections[3]?.aiWritten).toBe(false);
    expect(body.sections.slice(1).every((s) => s.aiWritten === false)).toBe(true);
  });

  it('leaves the summary empty and gives no writtenAt until the summary is written', async () => {
    const report = await getReport((await makeTestedProject()).id);
    expect(report).not.toHaveProperty('writtenAt');
    expect(report.stale).toBe(false);
    expect(report.sections[0]).toEqual({ title: 'Summary', aiWritten: true, body: '' });
  });

  it('lists every version with its confirmation, change, clauses, wording and note', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Policy and versions');
    expect(section.body).toBe('skas-2026.pdf has 2 versions. Version 2 is the latest confirmed reading.');
    expect(section.table).toEqual({
      columns: ['Version', 'Confirmed', 'What the change does', 'Clauses changed', 'Wording', 'Your note'],
      rows: [
        ['Version 1', '5 Dec 2026, 08:00', 'The uploaded policy', '—', 'From the PDF', '—'],
        ['Version 2', '5 Dec 2026, 10:00', 'Add another way to complete a step', '10', 'Suggested by AI', 'Counters open on Saturdays too.'],
      ],
    });
  });

  it('counts who was tested by where they came from and their outcome, and names the DOSM tables', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Who was tested');
    expect(section.body).toBe('We tested 7 citizens on version 1. They live in Sarawak.');
    expect(section.list).toEqual([
      'Data source: DOSM table hies_state_percentile (2024)', 'Data source: DOSM table hh_profile_state (2024)',
      'Data source: DOSM table hh_access_internet (2025)', 'Data source: DOSM table hies_state (2024)',
      'Data source: DOSM table hh_poverty_state (2024)', 'Data source: DOSM table population_state (2023)',
    ]);
    expect(section.table).toEqual({
      columns: ['Test citizens', 'Can claim', 'Blocked', 'Not covered by this policy', 'Unknown', 'Total'],
      rows: [['Built by code for each situation', '2', '2', '2', '1', '7'], ['Everyone', '2', '2', '2', '1', '7']],
    });
  });

  it('lists the issues most severe first, with their counts, calling an issue New only in the version that found it', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Issues by severity');
    expect(section.body).toBe('3 issues: 1 critical, 1 medium, 1 low. 1 is fixed.');
    expect(section.table?.rows).toEqual([
      ['CZ-001', 'Critical', 'Clause 10', 'No way to complete acknowledge without the app or a counter', 'Open', '1'],
      ['CZ-003', 'Medium', 'Clause 10', "Clause 10 can't decide this case: app access unknown (Needs your judgement)", 'Open', '1'],
      ['CZ-002', 'Low', 'Clause 4', 'Clause 4 wording is unclear', 'Fixed', '0'],
    ]);
  });

  it('shows one witness per open issue by code labels, outcome and clause, never raw values', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Examples');
    expect(section.table).toEqual({
      columns: ['Issue', 'Test person', 'About them', 'Outcome', 'Clause'],
      rows: [
        ['CZ-001', 'H3', "Can't use the app; Can't reach a counter", 'Blocked', 'Clause 10'],
        ['CZ-003', 'H4', "App access unknown; Can't reach a counter", 'Unknown', 'Clause 10'],
      ],
    });
    expect(JSON.stringify(section)).not.toMatch(/Kong|Mary|3100|4200|RM/);
  });

  it('shows at most 3 examples', async () => {
    const issues = ['H1', 'H2', 'H3', 'H4'].map((id, n) => makeIssue({ id: `CZ-00${n + 1}`, key: `k${n}`, witnessIds: [id] }));
    const section = sectionOf(await getReport((await makeTestedProject({ issues })).id), 'Examples');
    expect(section.table?.rows.map((row) => row[0])).toEqual(['CZ-001', 'CZ-002', 'CZ-003']);
  });

  it('counts each retest by the UI words, and says which changes wait for a decision', async () => {
    const counts = { fixed: 1, still_broken: 1, side_effect: 2, intended_change: 1, still_works: 2, unchanged_other: 0 };
    const decided = {
      fromVersion: 1, toVersion: 2, transitions: [], newIssueKeys: ['10:x'], counts,
      decisions: [{ citizenId: 'H7', decision: 'approve' as const, at: T3 }, { citizenId: 'H6', decision: 'reject' as const, at: T3 }],
    };
    const section = sectionOf(await getReport((await makeTestedProject({ retests: [decided] })).id), 'Changes and retest results');
    expect(section.table).toEqual({
      columns: [
        'Change', 'Fixed', 'Still blocked', 'Side effect of your change', 'Intended change', 'Can still claim', 'No change', 'Other change',
        'New issues',
      ],
      rows: [['V1 to V2', '1', '1', '2', '1', '2', '0', '0', '1']],
    });
    expect(section.list).toEqual(['V1 to V2: nothing got worse.', 'V1 to V2: 1 marked as intended, 1 asked to undo, 1 waiting for your decision.']);
  });

  it('counts a real retest of the tested project', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Changes and retest results');
    expect(section.table?.rows).toEqual([['V1 to V2', '1', '1', '0', '0', '2', '3', '0', '0']]);
    expect(section.list).toEqual(['V1 to V2: nothing got worse.']);
  });

  it('says what a retest made worse from the shared fact, here and in the AI facts, never that nothing did', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });
    const counts = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };
    const retest = { fromVersion: 1, toVersion: 2, transitions: [], newIssueKeys: [], counts, ...strSara.retestV2 };
    const project = await makeTestedProject({ retests: [retest] });
    const section = sectionOf(await getReport(project.id), 'Changes and retest results');
    expect(section.list?.[0]).toBe('V1 to V2: CZ-002 got worse; an estimated 279,489 more households now face a barrier.');
    expect(section.list?.join(' ')).not.toMatch(/nothing got worse|no regressions/i);
    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    expect(factsSent(sent[0]).retests[0]?.gotWorse).toEqual({
      issues: ['CZ-002'], citizensWhoLostTheirClaim: 0, moreBlockedHouseholds: 279489, fewerEligibleHouseholds: 0,
    });
  });

  it('counts a move such as Unknown to Blocked as Other change, never No change, here and in the AI facts', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });
    const transitions: Transition[] = [
      { citizenId: 'H4', before: 'unknown', after: 'blocked', kind: 'unchanged_other', issueKeyAfter: '10:step:acknowledge:channel' },
      { citizenId: 'H5', before: 'excluded', after: 'excluded', kind: 'unchanged_other' },
      { citizenId: 'H1', before: 'route_open', after: 'route_open', kind: 'still_works' },
    ];
    const counts = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 1, unchanged_other: 2 };
    const project = await makeTestedProject({ retests: [{ fromVersion: 1, toVersion: 2, transitions, newIssueKeys: [], counts }] });
    const section = sectionOf(await getReport(project.id), 'Changes and retest results');
    expect(section.table?.rows).toEqual([['V1 to V2', '0', '0', '0', '0', '1', '1', '1', '0']]);
    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    expect(factsSent(sent[0]).retests[0]?.counts).toMatchObject({ 'Can still claim': 1, 'No change': 1, 'Other change': 1 });
  });

  it('says what was not tested: situations with no test person and clauses with no rule', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'What we did not test');
    expect(section.body).toBe('Test citizens reached 9 of 12 situations. 2 more situations could not be measured, because nobody knows whether those people can use the app.');
    expect(section.list).toEqual(["Someone who earns exactly the limit and can't reach a counter.", 'Clause 12 has no rule a computer can check.']);
  });

  it('gives the limits of a public run: synthetic citizens and DOSM bins, with no AI line when the AI proposed nobody', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Limits of the evidence');
    expect(section.list).toEqual([SYNTHETIC_LIMIT, DOSM_LIMIT, UNKNOWN_LIMIT, RULES_LIMIT]);
  });

  it('adds the AI line to the limits once the AI proposed someone', async () => {
    const proposed: Citizen = { ...fixtureCitizens()[0]!, id: 'CZ-R2-0001', origin: 'architect', round: 2 };
    const project = await makeTestedProject({ suite: [...fixtureCitizens(), proposed] });
    const section = sectionOf(await getReport(project.id), 'Limits of the evidence');
    expect(section.list).toEqual([SYNTHETIC_LIMIT, DOSM_LIMIT, AI_LIMIT, UNKNOWN_LIMIT, RULES_LIMIT]);
  });

  it('records every sign-off with its date, oldest first, adding confirmations the approvals miss', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Sign-off record');
    expect(section.table).toEqual({
      columns: ['When', 'What'],
      rows: [
        ['5 Dec 2026, 08:00', 'Confirmed the reading of version 1'], ['5 Dec 2026, 10:00', 'Confirmed the reading of version 2'],
        ['5 Dec 2026, 11:00', 'Marked CZ-002 as fixed'],
      ],
    });
  });

  it('returns all 9 sections before any test, saying plainly what is missing', async () => {
    const project = await saveProject({ versions: [{ number: 1, model: V1_MODEL, editedClauseIds: [] }] });
    const report = await getReport(project.id);
    expect(report.sections.map((s) => s.title)).toEqual(TITLES);
    expect(report).not.toHaveProperty('writtenAt');
    expect(Object.fromEntries(report.sections.map((s) => [s.title, s.body]))).toEqual({
      Summary: '', 'Policy and versions': 'The policy has 1 version. No reading is confirmed yet.', 'Who was tested': 'Not tested yet.',
      'Issues by severity': 'Not tested yet.', Examples: 'Not tested yet.', 'Changes and retest results': 'No changes retested yet.',
      'What we did not test': 'Not tested yet.', 'Limits of the evidence': 'Read the results with these limits in mind.',
      'Sign-off record': 'Nothing signed off yet.',
    });
  });

  it('says when the project does not exist', async () => {
    const res = await app.request('/api/projects/p-missing/report');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'This project no longer exists.' });
  });
});

describe('POST /api/projects/:id/report', () => {
  it('saves the AI summary and recommendations, marks them AI-written, and logs the call', async () => {
    const send = vi.fn().mockResolvedValue(reply(AI_TEXT));
    bedrock.setSendForTests(send);
    const project = await makeTestedProject();
    expect(await runReport(project.id)).toMatchObject({ type: 'done', data: { writtenAt: expect.any(String) } });
    const saved = await reload(project.id);
    expect(saved.report).toEqual({
      markdown: 'Two issues are still open. Clause 10 still blocks one person.\n\n- Add a counter route to clause 10.', at: expect.any(String),
      summary: 'Two issues are still open. Clause 10 still blocks one person.', recommendations: ['Add a counter route to clause 10.'],
      factsHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
    expect(saved.aiLog).toHaveLength(1);
    expect(saved.aiLog[0]).toMatchObject({ purpose: 'impact report', modelId: 'global.anthropic.claude-sonnet-4-6', inputTokens: 1000, outputTokens: 200 });
    const report = await getReport(project.id);
    expect(report.writtenAt).toBe(saved.report?.at);
    expect(report.stale).toBe(false);
    expect(report.sections[0]).toEqual({
      title: 'Summary', aiWritten: true, body: 'Two issues are still open. Clause 10 still blocks one person.', list: ['Add a counter route to clause 10.'],
    });
  });

  it('refuses a summary with a number that is not in the facts, after one retry, and logs both billed attempts', async () => {
    const send = vi.fn().mockResolvedValue(reply({ summary: 'About 99 households are blocked.', recommendations: ['Fix clause 10.'] }));
    bedrock.setSendForTests(send);
    const project = await makeTestedProject();
    expect(await runReport(project.id)).toEqual({ type: 'failed', message: 'The AI answer did not match the expected format.', kind: 'invalid_output' });
    expect(send).toHaveBeenCalledTimes(2);
    const retry = (send.mock.calls[1]?.[0] as ConverseCommandInput).messages?.[0]?.content?.[0]?.text ?? '';
    expect(retry).toContain('These numbers are not in the facts: 99.');
    const saved = await reload(project.id);
    expect(saved).not.toHaveProperty('report');
    expect(saved.aiLog).toHaveLength(2);
    expect(saved.aiLog.every((call) => call.purpose === 'impact report' && call.costUsd > 0)).toBe(true);
  });

  it('marks the summary stale once the results change, and fresh again once it is rewritten', async () => {
    bedrock.setSendForTests(vi.fn().mockResolvedValue(reply(AI_TEXT)));
    const project = await makeTestedProject();
    await runReport(project.id);
    expect((await getReport(project.id)).stale).toBe(false);
    await store.updateProject(project.id, (current) => ok({ ...current, approvals: [...current.approvals, { at: T3, what: 'Marked CZ-001 as fixed' }] }));
    expect((await getReport(project.id)).stale).toBe(true);
    await runReport(project.id);
    expect((await getReport(project.id)).stale).toBe(false);
    const counts = { fixed: 1, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };
    await store.updateProject(project.id, (current) => ok({ ...current, retests: [...current.retests, { fromVersion: 2, toVersion: 3, transitions: [], newIssueKeys: [], counts }] }));
    expect((await getReport(project.id)).stale).toBe(true);
  });

  it('reads a summary saved without a facts hash as stale, since it cannot be checked', async () => {
    const report = { markdown: 'Old summary.', at: T3, summary: 'Old summary.', recommendations: [] };
    const body = await getReport((await makeTestedProject({ report })).id);
    expect(body).toMatchObject({ writtenAt: T3, stale: true });
  });

  it.each(['run', 'discover'])('waits for a running %s job before writing, without calling the AI', async (kind) => {
    const send = vi.fn();
    bedrock.setSendForTests(send);
    const project = await makeTestedProject();
    let finish = (): void => {};
    const testJob = startJob(kind, project.id, () => new Promise<void>((resolve) => { finish = resolve; }));
    const res = await postReport(project.id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Wait for the test run to finish.' });
    expect(send).not.toHaveBeenCalled();
    finish();
    expect((await eventsOf(testJob)).at(-1)).toEqual({ type: 'done' });
  });

  it('asks for a test run first when the latest run tested nobody', async () => {
    const send = vi.fn();
    bedrock.setSendForTests(send);
    const project = await makeTestedProject({ runs: [makeRun(fixtureCitizens()), { ...makeRun([]), id: 'run-2' }] });
    const res = await postReport(project.id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Run the tests first.' });
    expect(send).not.toHaveBeenCalled();
  });

  it('fails the job with a plain message and still logs the billed call', async () => {
    bedrock.setSendForTests(vi.fn().mockResolvedValue(reply({ summary: '   ', recommendations: [] })));
    const project = await makeTestedProject();
    expect(await runReport(project.id)).toEqual({ type: 'failed', message: "The AI didn't write a summary. Please try again.", kind: 'invalid_output' });
    const saved = await reload(project.id);
    expect(saved).not.toHaveProperty('report');
    expect(saved.aiLog).toHaveLength(1);
    expect(saved.aiLog[0]).toMatchObject({ purpose: 'impact report', output: { failed: 'invalid_output' } });
  });

  it('refuses a second report while one is being written', async () => {
    let release = (): void => {};
    const send = vi.fn(() => new Promise<ConverseCommandOutput>((resolve) => { release = () => resolve(reply(AI_TEXT)); }));
    bedrock.setSendForTests(send);
    const project = await makeTestedProject();
    const first = (await (await postReport(project.id)).json()) as { jobId: string };
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    const second = await postReport(project.id);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: 'The summary is already being written. Wait for it to finish.' });
    release();
    expect((await eventsOf(first.jobId)).at(-1)).toMatchObject({ type: 'done' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('asks for a test run first, without calling the AI', async () => {
    const send = vi.fn();
    bedrock.setSendForTests(send);
    const project = await saveProject({ versions: twoVersions() });
    const res = await postReport(project.id);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'Run the tests first.' });
    expect(send).not.toHaveBeenCalled();
  });

  it('says when the project does not exist', async () => {
    const res = await postReport('p-missing');
    expect(res.status).toBe(404);
  });
});

describe('the report in Bahasa Malaysia', () => {
  const MS_TEXT = { summary: 'Dua isu masih terbuka. Fasal 10 masih menyekat seorang rakyat.', recommendations: ['Tambah laluan kaunter pada Fasal 10.'] };

  /** Reads a project's report in one language through the API. */
  async function getReportIn(projectId: string, language: string): Promise<ReportBody> {
    const res = await app.request(`/api/projects/${projectId}/report?language=${language}`);
    expect(res.status).toBe(200);
    return (await res.json()) as ReportBody;
  }

  it('asks for formal Malaysian Bahasa Malaysia, with the same facts the English summary gets', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(sent.length === 1 ? AI_TEXT : MS_TEXT); });
    const project = await makeTestedProject();
    expect(await runReport(project.id)).toMatchObject({ type: 'done', data: { language: 'en' } });
    expect(await runReport(project.id, 'ms')).toMatchObject({ type: 'done', data: { writtenAt: expect.any(String), language: 'ms' } });
    const [english, malay] = sent;
    expect(malay?.system?.[0]?.text).toContain('formal Malaysian government Bahasa Malaysia');
    expect(malay?.system?.[0]?.text).toContain('never Indonesian');
    const prompt = malay?.messages?.[0]?.content?.[0]?.text ?? '';
    expect(prompt.endsWith('Write the summary and recommendations in formal Malaysian government Bahasa Malaysia, using only numbers present in the facts.')).toBe(true);
    expect(factsSent(malay)).toEqual(factsSent(english));
    expect(english?.system?.[0]?.text).not.toContain('Bahasa Malaysia');
  });

  it('keeps each language\'s summary apart: neither is shown for the other, and both are saved and logged', async () => {
    bedrock.setSendForTests(vi.fn().mockResolvedValue(reply(MS_TEXT)));
    const project = await makeTestedProject();
    await runReport(project.id, 'ms');
    const saved = await reload(project.id);
    expect(saved).not.toHaveProperty('report');
    expect(saved.reportMs).toMatchObject({ summary: MS_TEXT.summary, recommendations: MS_TEXT.recommendations, factsHash: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(saved.aiLog).toHaveLength(1);

    const english = await getReport(project.id);
    expect(english.sections[0]).toEqual({ title: 'Summary', aiWritten: true, body: '' });
    expect(english).not.toHaveProperty('writtenAt');
    const malay = await getReportIn(project.id, 'ms');
    expect(malay.sections[0]).toEqual({ title: 'Summary', aiWritten: true, body: MS_TEXT.summary, list: MS_TEXT.recommendations });
    expect(malay).toMatchObject({ writtenAt: saved.reportMs?.at, stale: false });

    bedrock.setSendForTests(vi.fn().mockResolvedValue(reply(AI_TEXT)));
    await runReport(project.id, 'en');
    const both = await reload(project.id);
    expect(both.reportMs).toEqual(saved.reportMs);
    expect((await getReportIn(project.id, 'ms')).sections[0]?.body).toBe(MS_TEXT.summary);
    expect((await getReportIn(project.id, 'en')).sections[0]?.body).toBe('Two issues are still open. Clause 10 still blocks one person.');
  });

  it('reuses a Bahasa Malaysia summary already written: switching language reads it without calling the AI', async () => {
    const send = vi.fn().mockResolvedValue(reply(MS_TEXT));
    bedrock.setSendForTests(send);
    const project = await makeTestedProject();
    await runReport(project.id, 'ms');
    expect(send).toHaveBeenCalledTimes(1);
    await getReportIn(project.id, 'en');
    const again = await getReportIn(project.id, 'ms');
    expect(again.sections[0]?.body).toBe(MS_TEXT.summary);
    expect(send).toHaveBeenCalledTimes(1);
    expect((await reload(project.id)).aiLog).toHaveLength(1);
  });

  it('gives the code-built sections, and every number in them, the same in both languages', async () => {
    const project = await makeTestedProject();
    const english = await getReportIn(project.id, 'en');
    const malay = await getReportIn(project.id, 'ms');
    expect(malay.sections.slice(1)).toEqual(english.sections.slice(1));
    expect(malay.stale).toBe(english.stale);
  });

  it('marks a Bahasa Malaysia summary stale once the results change, like the English one', async () => {
    bedrock.setSendForTests(vi.fn().mockResolvedValue(reply(MS_TEXT)));
    const project = await makeTestedProject();
    await runReport(project.id, 'ms');
    expect((await getReportIn(project.id, 'ms')).stale).toBe(false);
    await store.updateProject(project.id, (current) => ok({ ...current, approvals: [...current.approvals, { at: T3, what: 'Marked CZ-001 as fixed' }] }));
    expect((await getReportIn(project.id, 'ms')).stale).toBe(true);
  });

  it('refuses a language it does not know, on GET and POST, without calling the AI', async () => {
    const send = vi.fn();
    bedrock.setSendForTests(send);
    const project = await makeTestedProject();
    const read = await app.request(`/api/projects/${project.id}/report?language=id`);
    expect(read.status).toBe(400);
    expect(await read.json()).toEqual({ error: 'Choose English (en) or Bahasa Malaysia (ms) for the report.' });
    const write = await postReport(project.id, 'id');
    expect(write.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('the report prompt', () => {
  const NAMES = ['Zulkarnain Rahim', 'Siti Aminah Kassim', 'Ah Kow Lim'];
  const INCOMES = [3917, 4213, 2689];
  const FORBIDDEN = [
    '3917', '3,917', '4213', '4,213', '2689', '2,689', 'Zulkarnain', 'Siti Aminah', 'Ah Kow', 'From your list, row', 'CZ-ROW',
    'penerima-rahsia', 'Officer note marker Quux', 'AI note marker Wibble', 'SKAS 2026',
  ];

  /** Builds one citizen from a private list row, as the population feature does: real facts, a made-up face. */
  function privateRow(row: number): Citizen {
    const fact = (key: Fact['key'], value: Fact['value']): Fact => ({ key, value, source: 'data' });
    return {
      id: `CZ-ROW-000${row}`, name: NAMES[row - 2] ?? '', story: `From your list, row ${row}.`, origin: 'private_row', round: 1, createdInVersion: 1,
      facts: [
        fact('householdIncome', INCOMES[row - 2] ?? 0), fact('appAccess', row === 4 ? 'usable' : 'not_usable'),
        fact('counterReachable', row === 3), fact('hasHelper', true), fact('onRecipientList', true), fact('actsOnDay', 'in_window'),
      ],
    };
  }

  it('asks for the report in English even when the policy is written in Bahasa Melayu', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });
    const malay = (model: PolicyModel): PolicyModel => ({
      ...model,
      clauses: model.clauses.map((clause) => ({ ...clause, text: 'Pemohon hendaklah warganegara Malaysia dan pendapatan isi rumah bulanan tidak melebihi RM2,500.' })),
    });
    const versions = twoVersions().map((version) => ({ ...version, model: malay(version.model) }));
    const project = await makeTestedProject({ versions });
    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    const system = sent[0]?.system?.[0]?.text ?? '';
    const prompt = sent[0]?.messages?.[0]?.content?.[0]?.text ?? '';
    expect(system).toContain('formal English');
    expect(system).not.toContain('Bahasa Melayu');
    expect(prompt.endsWith('Write the summary and recommendations in formal English, using only numbers present in the facts.')).toBe(true);
    expect(factsSent(sent[0])).not.toHaveProperty('language');
  });

  it('calls an issue New only in the version that found it', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });
    const fresh = makeIssue({ id: 'CZ-004', key: 'fresh', firstSeenVersion: 2, status: 'new', history: [{ version: 2, status: 'new' }] });
    const project = await makeTestedProject({ issues: [...threeIssues(), fresh] });
    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    const facts = factsSent(sent[0]);
    expect(facts.issues.map((issue) => [issue.id, issue.status])).toEqual([['CZ-001', 'Open'], ['CZ-004', 'New'], ['CZ-003', 'Open'], ['CZ-002', 'Fixed']]);
  });

  it('gives the limits of a private list: real figures under made-up names, never synthetic, and no DOSM line', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });
    const proposed: Citizen = { ...privateRow(2), id: 'CZ-R2-0001', origin: 'architect', round: 2, facts: fixtureCitizens()[0]!.facts };
    const suite = [privateRow(2), privateRow(3), proposed];
    const project = await saveProject({
      versions: twoVersions(), suite, runs: [makeRun(suite)], population: { mode: 'private', fileName: 'list.csv', rowCount: 2, mapping: {} },
    });
    const limits = [LIST_LIMIT, AI_LIMIT, UNKNOWN_LIMIT, RULES_LIMIT];
    expect(sectionOf(await getReport(project.id), 'Limits of the evidence').list).toEqual(limits);
    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    expect(factsSent(sent[0]).limits).toEqual(limits);
    expect(JSON.stringify(sent)).not.toMatch(/synthetic|DOSM/);
  });

  it('sends only code-built facts: never a name, raw value, row id, file name, note or AI note', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });
    const suite = [2, 3, 4].map(privateRow);
    const versions = twoVersions().map((version) => (version.number === 2 ? { ...version, intentNote: 'Officer note marker Quux' } : version));
    const judgement = makeIssue({ id: 'CZ-003', type: 'judgement', severity: 'medium', witnessIds: ['CZ-ROW-0002'], aiNote: 'AI note marker Wibble' });
    const decision = 'Marked the change for CZ-ROW-0002 (V1 to V2) as intended';
    const project = await saveProject({
      versions, suite, runs: [makeRun(suite)], issues: [makeIssue({ witnessIds: ['CZ-ROW-0002', 'CZ-ROW-0003'] }), judgement],
      population: { mode: 'private', fileName: 'penerima-rahsia.csv', rowCount: 3, mapping: {} },
      retests: [{ fromVersion: 1, toVersion: 2, transitions: [], newIssueKeys: [], counts: { fixed: 1, still_broken: 1, side_effect: 1, intended_change: 0, still_works: 0, unchanged_other: 0 } }],
      approvals: [{ at: T3, what: decision }],
    });
    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    expect(sent).toHaveLength(1);
    const everything = JSON.stringify(sent);
    for (const value of FORBIDDEN) expect(everything).not.toContain(value);
    for (const value of ['Your own list of 3 people', 'No way to complete acknowledge without the app or a counter', 'Side effect of your change',
      'Marked the change for a person from your list (V1 to V2) as intended', 'Can claim']) {
      expect(everything).toContain(value);
    }
  });

  it('includes dynamic stateIndicators and deduplicated DOSM dataset citations for public-mode policies without leaking PII', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });
    const suite = fixtureCitizens();
    const model: PolicyModel = {
      ...V2_MODEL,
      clauses: [...V2_MODEL.clauses, { id: '13', page: 3, text: 'Covers hospital and clinic visits amid rising cost of living.' }],
    };
    const project = await saveProject({
      versions: [{ number: 1, model, editedClauseIds: [], confirmedAt: T0 }],
      population: SWK,
      suite,
      runs: [makeRun(suite, model)],
    });
    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    const sentFacts = factsSent(sent[0]);
    expect(sentFacts.stateIndicators).toEqual(expect.arrayContaining([
      expect.objectContaining({
        state: 'Sarawak',
        domain: 'income_poverty',
        label: 'Absolute poverty rate',
        value: '8.4%',
        year: 2024,
        source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state',
      }),
      expect.objectContaining({
        state: 'Sarawak',
        domain: 'healthcare',
        label: 'Hospital beds per 10,000 population',
        year: expect.any(Number),
        source: 'https://open.dosm.gov.my/data-catalogue/hospital_beds',
      }),
    ]));
    expect(sentFacts.dataSources).toEqual(expect.arrayContaining([
      'DOSM table hies_state_percentile (2024)',
      'DOSM table hh_poverty_state (2024)',
      expect.stringContaining('DOSM table hospital_beds ('),
    ]));
    expect(new Set(sentFacts.dataSources).size).toBe(sentFacts.dataSources.length);
    const everything = JSON.stringify(sent);
    for (const value of FORBIDDEN) expect(everything).not.toContain(value);
  });
});

describe('stratified populationImpact and impactDelta', () => {
  /** Builds a stratified citizen in Sarawak with a full OpenDOSM profile for populationImpact weighting. */
  function stratifiedCitizen(id: string, appUsable: boolean, hardcore: boolean): Citizen {
    const base = fixtureCitizens()[appUsable ? 0 : 2]!;
    return {
      ...base,
      id,
      name: `Stratified Secret ${id}`,
      story: `Stratified story ${id} RM 1234`,
      origin: 'stratified',
      facts: [
        { key: 'state', value: 'SWK', source: 'data' },
        { key: 'householdIncome', value: hardcore ? 900 : 2500, source: 'data' },
        { key: 'age', value: hardcore ? 68 : 35, source: 'data' },
        { key: 'onRecipientList', value: true, source: 'data' },
        { key: 'appAccess', value: appUsable ? 'usable' : 'not_usable', source: 'data' },
        { key: 'counterReachable', value: false, source: 'data' },
        { key: 'hasHelper', value: false, source: 'data' },
        { key: 'actsOnDay', value: 'in_window', source: 'data' },
      ],
      profile: {
        sex: 'female',
        citizenship: 'citizen',
        ageBand: hardcore ? 'senior' : 'working_age',
        employmentStatus: hardcore ? 'outside_labour_force' : 'employed',
        povertyStatus: hardcore ? 'hardcore' : 'none',
        belowMeanExpenditure: hardcore,
        hasInternet: appUsable,
        incomePercentile: hardcore ? 10 : 50,
      },
    };
  }

  it('computes populationImpact and impactDelta on GET /report, preserves 9 titles, and sends grounded facts on POST /report without PII', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });

    const suite = [
      stratifiedCitizen('SWK-S1', true, false),
      stratifiedCitizen('SWK-S2', false, true),
    ];
    const runV1: Run = { ...makeRun(suite, V1_MODEL), id: 'run-v1', version: 1 };
    const runV2: Run = { ...makeRun(suite, V2_MODEL), id: 'run-v2', version: 2 };
    const retest = compareVersions({ before: runV1.journeys, after: runV2.journeys, intents: ['add_route'] });
    const project = await saveProject({
      pdfName: 'skas-2026.pdf',
      versions: twoVersions(),
      population: SWK,
      suite,
      runs: [runV1, runV2],
      retests: [retest],
      issues: [],
    });

    const report = await getReport(project.id);
    expect(report.sections.map((s) => s.title)).toEqual(TITLES);
    expect(report.populationImpact).toBeDefined();
    expect(report.populationImpact?.statesIncluded).toEqual(['SWK']);
    expect(report.populationImpact?.totalHouseholds).toBeGreaterThan(0);

    const tested = sectionOf(report, 'Who was tested');
    expect(tested.table?.rows.map((row) => row[0])).toContain('OpenDOSM-grounded simulated citizens');
    expect(tested.list?.some((line) => line.startsWith('Projected Malaysian households ('))).toBe(true);
    expect(tested.list?.some((line) => line.includes('Hardcore poverty (Miskin Tegar)'))).toBe(true);

    const limits = sectionOf(report, 'Limits of the evidence');
    expect(limits.list?.some((line) => line.includes('OpenDOSM-weighted estimates from synthetic stratified citizens'))).toBe(true);

    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    expect(sent).toHaveLength(1);
    const sentFacts = factsSent(sent[0]);
    expect(sentFacts.populationImpact).toEqual(report.populationImpact);

    const everything = JSON.stringify(sent);
    expect(everything).not.toContain('Stratified Secret');
    expect(everything).not.toContain('Stratified story');
    expect(everything).not.toContain('1234');
  });

  it('includes impactDelta across versions on GET /report and POST /report when runs on two versions have populationImpact', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });

    const suite = [
      stratifiedCitizen('SWK-S1', true, false),
      stratifiedCitizen('SWK-S2', false, true),
    ];
    const runV1: Run = { ...makeRun(suite, V1_MODEL), id: 'run-v1', version: 1 };
    const runV2: Run = { ...makeRun(suite, V2_MODEL), id: 'run-v2', version: 2 };

    // First load report for V1-only to capture a real V1 PopulationImpact snapshot.
    const v1Project = await saveProject({
      versions: twoVersions(),
      population: SWK,
      suite,
      runs: [runV1],
    });
    const v1Impact = (await getReport(v1Project.id)).populationImpact;
    expect(v1Impact).toBeDefined();

    const project = await saveProject({
      versions: twoVersions(),
      population: SWK,
      suite,
      runs: [{ ...runV1, populationImpact: v1Impact }, runV2],
      retests: [compareVersions({ before: runV1.journeys, after: runV2.journeys, intents: ['add_route'] })],
    });

    const report = await getReport(project.id);
    expect(report.impactDelta).toMatchObject({ fromVersion: 1, toVersion: 2 });
    const retests = sectionOf(report, 'Changes and retest results');
    expect(retests.list?.some((line) => line.startsWith('Projected household delta (V1 to V2):'))).toBe(true);

    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    expect(factsSent(sent[0]).impactDelta).toEqual(report.impactDelta);
  });

  it('reports the latest retest version 2 population figures, the same as Results, not the last run', async () => {
    const suite = [stratifiedCitizen('SWK-S1', true, false), stratifiedCitizen('SWK-S2', false, true)];
    const runV1: Run = { ...makeRun(suite, V1_MODEL), id: 'run-v1', version: 1 };
    const v1Project = await saveProject({ versions: twoVersions(), population: SWK, suite, runs: [runV1] });
    const v1Impact = (await getReport(v1Project.id)).populationImpact as PopulationImpact;
    const v2Impact: PopulationImpact = { ...v1Impact, overall: { ...v1Impact.overall, blocked: { households: 1234, pct: 12.3, sampleCount: 1 } } };
    const retest = {
      ...compareVersions({ before: runV1.journeys, after: runV1.journeys, intents: ['add_route'] }),
      toVersion: 2,
      impacts: {
        baseline: { version: 1, impact: v1Impact }, before: { version: 1, impact: v1Impact }, after: { version: 2, impact: v2Impact },
      },
    };
    const project = await saveProject({
      versions: twoVersions(), population: SWK, suite, runs: [{ ...runV1, populationImpact: v1Impact }], retests: [retest],
    });
    const report = await getReport(project.id);
    expect(report.populationImpact).toEqual(v2Impact);
  });

  it('never computes populationImpact or leaks CSV data for private-mode projects', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });

    const suite = [stratifiedCitizen('CZ-ROW-0002', false, true)];
    const project = await saveProject({
      versions: twoVersions(),
      suite,
      runs: [makeRun(suite)],
      population: { mode: 'private', fileName: 'rahsia.csv', rowCount: 1, mapping: {} },
    });

    const report = await getReport(project.id);
    expect(report).not.toHaveProperty('populationImpact');
    expect(report).not.toHaveProperty('impactDelta');
    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    const sentFacts = factsSent(sent[0]);
    expect(sentFacts).not.toHaveProperty('populationImpact');
    expect(sentFacts).not.toHaveProperty('impactDelta');
    const everything = JSON.stringify(sent);
    expect(everything).not.toContain('rahsia.csv');
    expect(everything).not.toContain('Stratified Secret');
    expect(everything).not.toContain('1234');
  });

  it('surfaces 10,000-profile statistical microsimulation count and methodological caveat in GET /report, ReportFacts, and BM summary', async () => {
    const sent: ConverseCommandInput[] = [];
    const bmMicrosimText = {
      summary: 'Mikrosimulasi statistik ke atas 10000 profil sintetik OpenDOSM menganggarkan 400000 isi rumah (60%) Boleh menuntut di Sarawak; anggapan tertakluk kepada model populasi sintetik OpenDOSM.',
      recommendations: ['Semak Fasal 10 bagi isi rumah yang Disekat.'],
    };
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(bmMicrosimText); });

    const suite = [
      stratifiedCitizen('SWK-S1', true, false),
      stratifiedCitizen('SWK-S2', false, true),
    ];
    const microsimImpact: PopulationImpact = {
      sampleSize: DEFAULT_MICROSIM_COUNT,
      totalHouseholds: 666_667,
      statesIncluded: ['SWK'],
      dataYear: 2024,
      method: 'statistical_microsimulation',
      caveat: MICROSIM_CAVEAT,
      overall: {
        eligible: { pct: 60.0, households: 400_000, sampleCount: 6000 },
        blocked: { pct: 25.0, households: 166_667, sampleCount: 2500 },
        notCovered: { pct: 15.0, households: 100_000, sampleCount: 1500 },
        unclear: { pct: 0, households: 0, sampleCount: 0 },
      },
      byState: [
        {
          state: 'SWK',
          stateName: 'Sarawak',
          totalHouseholds: 666_667,
          sampleSize: DEFAULT_MICROSIM_COUNT,
          outcomes: {
            eligible: { pct: 60.0, households: 400_000, sampleCount: 6000 },
            blocked: { pct: 25.0, households: 166_667, sampleCount: 2500 },
            notCovered: { pct: 15.0, households: 100_000, sampleCount: 1500 },
            unclear: { pct: 0, households: 0, sampleCount: 0 },
          },
        },
      ],
      vulnerableGroups: [],
    };
    const runV1: Run = { ...makeRun(suite, V1_MODEL), id: 'run-microsim', version: 1, populationImpact: microsimImpact };
    const project = await saveProject({
      pdfName: 'skas-2026.pdf',
      versions: twoVersions(),
      population: SWK,
      suite,
      runs: [runV1],
      issues: [makeIssue()],
    });

    const report = await getReport(project.id);
    expect(report.sections.map((s) => s.title)).toEqual(TITLES);
    expect(report.populationImpact).toEqual(microsimImpact);

    const tested = sectionOf(report, 'Who was tested');
    expect(tested.list?.some((line) => line.includes('10,000 synthetic profiles'))).toBe(true);
    expect(tested.list).toContain(MICROSIM_CAVEAT);

    const limits = sectionOf(report, 'Limits of the evidence');
    expect(limits.list).toContain(MICROSIM_CAVEAT);

    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    expect(sent).toHaveLength(1);
    const sentFacts = factsSent(sent[0]);
    expect(sentFacts.populationImpact?.sampleSize).toBe(10_000);
    expect(sentFacts.populationImpact?.method).toBe('statistical_microsimulation');
    expect(sentFacts.populationImpact?.caveat).toBe(MICROSIM_CAVEAT);
    expect(sentFacts.limits).toContain(MICROSIM_CAVEAT);
    expect(JSON.stringify(report.sections)).not.toContain('upper bound');
    expect(sentFacts.limits.join(' ')).not.toContain("can't check");
  });

  it('says plainly, in the report and in the facts the AI gets, that Blocked is an upper bound when who qualifies was assumed', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return reply(AI_TEXT); });
    const outcomes = {
      eligible: { pct: 0, households: 0, sampleCount: 0 },
      blocked: { pct: 7.3, households: 553_652, sampleCount: 727 },
      notCovered: { pct: 0, households: 0, sampleCount: 0 },
      unclear: { pct: 92.7, households: 7_061_647, sampleCount: 9273 },
    };
    const assumedImpact: PopulationImpact = {
      sampleSize: DEFAULT_MICROSIM_COUNT, totalHouseholds: 7_615_299, statesIncluded: ['SWK'], dataYear: 2024,
      method: 'statistical_microsimulation', caveat: MICROSIM_CAVEAT, overall: outcomes,
      byState: [{ state: 'SWK', stateName: 'Sarawak', totalHouseholds: 7_615_299, sampleSize: DEFAULT_MICROSIM_COUNT, outcomes }],
      vulnerableGroups: [],
      assumedCoverage: { unchecked: ['Vehicle ownership', 'Occupation'], households: 7_615_299, pct: 100, blockedHouseholds: 553_652 },
    };
    const assumedDelta: ImpactDelta = {
      fromVersion: 1, toVersion: 2, eligibleHouseholdsDelta: 0, eligiblePctDelta: 0, blockedHouseholdsDelta: 553_652, blockedPctDelta: 7.3,
      notCoveredHouseholdsDelta: 0, notCoveredPctDelta: 0, unclearHouseholdsDelta: -553_652, unclearPctDelta: -7.3, byStateDelta: [],
      assumedCoverage: true,
    };
    const suite = [stratifiedCitizen('SWK-S1', true, false)];
    const run: Run = { ...makeRun(suite, V1_MODEL), id: 'run-assumed', version: 1, populationImpact: assumedImpact, impactDelta: assumedDelta };
    const project = await saveProject({ versions: twoVersions(), population: SWK, suite, runs: [run], issues: [makeIssue()] });

    const report = await getReport(project.id);
    const line = "Who qualifies depends on facts the app can't check: Vehicle ownership, Occupation. The estimate assumed 7,615,299 households (100%) qualify, to test their later steps. So Blocked is an upper bound: up to 553,652 of the Blocked households are Blocked only if they qualify, and how many households Can claim can't be estimated.";
    expect(sectionOf(report, 'Who was tested').list).toContain(line);
    expect(sectionOf(report, 'Limits of the evidence').list).toContain(line);
    expect(sectionOf(report, 'Changes and retest results').list).toContain(
      "Who qualifies depends on facts the app can't check, so the Blocked changes are upper bounds: they hold only for households that qualify.",
    );

    expect(await runReport(project.id)).toMatchObject({ type: 'done' });
    const facts = factsSent(sent[0]);
    expect(facts.limits).toContain(line);
    expect(facts.populationImpact?.assumedCoverage).toEqual(assumedImpact.assumedCoverage);
    expect(facts.impactDelta?.assumedCoverage).toBe(true);
    const system = sent[0]?.system?.[0]?.text ?? '';
    expect(system).toContain('7. When populationImpact.assumedCoverage is present');
    expect(system).toContain('never state these figures as certain');
  });
});
