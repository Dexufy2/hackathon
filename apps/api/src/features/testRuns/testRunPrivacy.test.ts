import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { fixtureModel, type PolicyModel, type Project } from '@civic/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// The real AI services run here, with only the network call faked, so the prompts they build can be read.
let runTest: typeof import('./testRunLoop.js')['runTest'];
let discoverIssues: typeof import('./discoveryRound.js')['discoverIssues'];
let store: typeof import('../../services/projectStore.js');
let uploads: typeof import('../../services/uploadStore.js');
let bedrock: typeof import('../../services/bedrockService.js');
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'civic-privacy-'));
  vi.stubEnv('CIVIC_DATA_DIR', dataDir);
  runTest = (await import('./testRunLoop.js')).runTest;
  discoverIssues = (await import('./discoveryRound.js')).discoverIssues;
  store = await import('../../services/projectStore.js');
  uploads = await import('../../services/uploadStore.js');
  bedrock = await import('../../services/bedrockService.js');
});
afterAll(async () => {
  bedrock.setSendForTests();
  vi.unstubAllEnvs();
  await rm(dataDir, { recursive: true, force: true });
});

const HEADERS = ['nama', 'pendapatan', 'aplikasi', 'kaunter', 'pembantu'];
const ROWS = [
  ['Zulkarnain Rahim', '3917', 'tidak', 'tidak', 'ya'],
  ['Siti Aminah Kassim', 'RM 4,213', 'tidak', 'ya', 'ya'],
  ['Ah Kow Lim', '2689', 'ya', 'tidak', 'tidak'],
];
const MAPPING = { pendapatan: 'householdIncome', aplikasi: 'appAccess', kaunter: 'counterReachable', pembantu: 'hasHelper' } as const;
const RAW_VALUES = ['3917', '3,917', '4213', '4,213', '2689', '2,689', 'Zulkarnain', 'Siti Aminah', 'Ah Kow', 'Kassim', 'From your list', 'CZ-ROW'];
const AI_NAME = 'Proposed Person Xyzzy';
const AI_STORY = 'Story marker Plugh lives upriver.';

/** Builds a Converse reply whose only content is one tool call with the given input. */
function reply(input: unknown): ConverseCommandOutput {
  return {
    output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'tool', input: input as never } }] } },
    stopReason: 'tool_use', usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 }, metrics: { latencyMs: 5 }, $metadata: {},
  };
}

/** Answers each tool like the AI would: one stuck edge case from the architect, a cautious view from the reasoner. */
function fakeAnswer(input: ConverseCommandInput): ConverseCommandOutput {
  const tool = input.toolConfig?.tools?.[0]?.toolSpec?.name ?? '';
  if (tool === 'record_judgement') return reply({ assessment: 'cannot_tell', reasoning: 'Clause 10 is silent on helpers.', clauseIds: ['10'] });
  return reply({ citizens: [{ name: AI_NAME, story: AI_STORY, levels: { incomeBand: 'below', appAccess: 'not_usable', counterReachable: 'false', hasHelper: 'true' } }] });
}

/** The Appendix A model, but clause 10 doesn't say whether someone else may acknowledge for the recipient. */
function proxyUnclearModel(): PolicyModel {
  const model = fixtureModel(['app']);
  return { ...model, rules: model.rules.map((rule) => (rule.kind === 'step' ? { ...rule, proxyAllowed: 'unknown' as const } : rule)) };
}

/** Creates a private-mode project whose uploaded CSV holds names, incomes and access answers. */
async function makePrivateProject(): Promise<Project> {
  const created = await store.createProject('SKAS 2026');
  if (!created.ok) throw new Error(created.error);
  const project: Project = {
    ...created.data,
    versions: [{ number: 1, model: proxyUnclearModel(), editedClauseIds: [], confirmedAt: '2026-12-05T00:00:00.000Z' }],
    population: { mode: 'private', fileName: 'penerima.csv', rowCount: ROWS.length, mapping: MAPPING },
  };
  await store.saveProject(project);
  await uploads.saveRows(project.id, { fileName: 'penerima.csv', headers: HEADERS, rows: ROWS });
  return project;
}

describe('a private-mode run', () => {
  it('never sends a raw CSV value, name, story or row number to Bedrock', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return fakeAnswer(input); });
    const result = await runTest(await makePrivateProject(), () => {}, new AbortController().signal);
    if (!result.ok) throw new Error(result.error);
    const tools = sent.map((input) => input.toolConfig?.tools?.[0]?.toolSpec?.name);
    expect(tools.filter((t) => t === 'record_judgement').length).toBeGreaterThanOrEqual(2);
    expect(tools.filter((t) => t === 'propose_citizens')).toHaveLength(2);
    expect(result.data).toMatchObject({ rounds: 3, stopReason: '3 rounds done' });
    for (const input of sent) {
      const text = JSON.stringify(input);
      for (const value of [...RAW_VALUES, AI_NAME, AI_STORY]) expect(text).not.toContain(value);
    }
  });

  it('looking for new issues never sends them either, though the suite now holds the private rows', async () => {
    const sent: ConverseCommandInput[] = [];
    bedrock.setSendForTests(async (input) => { sent.push(input); return fakeAnswer(input); });
    const project = await makePrivateProject();
    const tested = await runTest(project, () => {}, new AbortController().signal);
    if (!tested.ok) throw new Error(tested.error);
    sent.length = 0;
    const found = await discoverIssues(project.id, 1, new AbortController().signal);
    if (!found.ok) throw new Error(found.error);
    expect(found.data.stopReason).toBe('Looked for new issues');
    expect(sent.map((input) => input.toolConfig?.tools?.[0]?.toolSpec?.name)).toEqual(['propose_citizens']);
    const saved = await store.loadProject(project.id);
    expect(saved.ok && saved.data.suite.filter((citizen) => citizen.origin === 'private_row')).toHaveLength(ROWS.length);
    for (const input of sent) {
      const text = JSON.stringify(input);
      for (const value of [...RAW_VALUES, AI_NAME, AI_STORY]) expect(text).not.toContain(value);
    }
  });
});
