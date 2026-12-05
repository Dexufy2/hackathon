import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import {
  compareVersions, fixtureCitizens, fixtureModel, runJourney,
  type Citizen, type Fact, type Issue, type PolicyModel, type PolicyVersion, type Population, type Project, type Run,
} from '@civic/core';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { followJob, type JobEvent } from '../../services/jobService.js';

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
const AI_TEXT = { summary: '  Two issues are still open. Clause 10 still blocks one person.  ', recommendations: [' Add a counter route to clause 10. ', '  '] };

interface Section { title: string; aiWritten: boolean; body: string; list?: string[]; table?: { columns: string[]; rows: string[][] } }
interface ReportBody { sections: Section[]; writtenAt?: string }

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

/** Finds one section of a report by its title. */
function sectionOf(report: ReportBody, title: string): Section {
  const section = report.sections.find((candidate) => candidate.title === title);
  if (!section) throw new Error(`No section ${title}`);
  return section;
}

/** Asks for the summary from the web app. */
async function postReport(projectId: string): Promise<Response> {
  return app.request(`/api/projects/${projectId}/report`, { method: 'POST', headers: { origin: WEB_ORIGIN } });
}

/** Collects a job's events until it is done or failed. */
async function eventsOf(jobId: string): Promise<JobEvent[]> {
  const events: JobEvent[] = [];
  for await (const event of followJob(jobId)) events.push(event);
  return events;
}

/** Starts the report job through the API and waits for its last event. */
async function runReport(projectId: string): Promise<JobEvent | undefined> {
  const res = await postReport(projectId);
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
      'Data source: DOSM table hh_access_internet (2025)',
    ]);
    expect(section.table).toEqual({
      columns: ['Test citizens', 'Can claim', 'Blocked', 'Not covered by this policy', 'Unknown', 'Total'],
      rows: [['Built by code for each situation', '2', '2', '2', '1', '7'], ['Everyone', '2', '2', '2', '1', '7']],
    });
  });

  it('lists the issues most severe first, with their counts', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Issues by severity');
    expect(section.body).toBe('3 issues: 1 critical, 1 medium, 1 low. 1 is fixed.');
    expect(section.table?.rows).toEqual([
      ['CZ-001', 'Critical', 'Clause 10', 'No way to complete acknowledge without the app or a counter', 'Open', '1'],
      ['CZ-003', 'Medium', 'Clause 10', "Clause 10 can't decide this case: app access unknown (Needs your judgement)", 'New', '1'],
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
      columns: ['Change', 'Fixed', 'Still broken', 'Side effect of your change', 'Intended change', 'Still can claim', 'No change', 'New issues'],
      rows: [['V1 to V2', '1', '1', '2', '1', '2', '0', '1']],
    });
    expect(section.list).toEqual(['V1 to V2: 1 marked as intended, 1 asked to undo, 1 waiting for your decision.']);
  });

  it('counts a real retest of the tested project', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Changes and retest results');
    expect(section.table?.rows).toEqual([['V1 to V2', '1', '1', '0', '0', '2', '3', '0']]);
    expect(section).not.toHaveProperty('list');
  });

  it('says what was not tested: situations with no test person and clauses with no rule', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'What we did not test');
    expect(section.body).toBe('Test citizens reached 9 of 12 situations. 2 more situations could not be measured, because nobody knows whether those people can use the app.');
    expect(section.list).toEqual(["Someone who earns exactly the limit and can't reach a counter.", 'Clause 12 has no rule a computer can check.']);
  });

  it('gives the fixed limits of the evidence', async () => {
    const section = sectionOf(await getReport((await makeTestedProject()).id), 'Limits of the evidence');
    expect(section.list).toHaveLength(5);
    expect(section.list?.join(' ')).toMatch(/synthetic.*DOSM.*Assumed for this test.*Unknown.*rules engine/);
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
    });
    expect(saved.aiLog).toHaveLength(1);
    expect(saved.aiLog[0]).toMatchObject({ purpose: 'impact report', modelId: 'global.anthropic.claude-sonnet-4-6', inputTokens: 1000, outputTokens: 200 });
    const report = await getReport(project.id);
    expect(report.writtenAt).toBe(saved.report?.at);
    expect(report.sections[0]).toEqual({
      title: 'Summary', aiWritten: true, body: 'Two issues are still open. Clause 10 still blocks one person.', list: ['Add a counter route to clause 10.'],
    });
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
});
