import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Project } from '@civic/core';
import { ok } from '@civic/core';

type RecordValue = NonNullable<PutCommand['input']['Item']>;
const records = new Map<string, RecordValue>();
const blobs = new Map<string, string>();
const dbKey = (key: RecordValue) => JSON.stringify([key.pk, key.sk]);
const rows = { fileName: 'demo.csv', headers: ['name'], rows: [['private marker']] };
let cloud: typeof import('./awsStorage.js');
let tenants: typeof import('./identity.js');
let projects: typeof import('./projectStore.js');
let uploads: typeof import('./uploadStore.js');
let jobs: typeof import('./durableJobs.js');
let budget: typeof import('./cloudSpend.js');
function as<T>(owner: string, work: () => T) { return tenants.identity.run({ owner, operation: 'job-1' }, work); }

beforeAll(async () => {
  for (const [k, v] of Object.entries({ CIVIC_AUTH_MODE: 'cognito', CIVIC_STORAGE: 'aws', CIVIC_TABLE: 'state',
    CIVIC_DATA_BUCKET: 'private', CIVIC_WORKER_NAME: 'worker', COGNITO_USER_POOL_ID: 'ap-southeast-5_test',
    COGNITO_CLIENT_ID: 'client', COGNITO_DOMAIN: 'https://test.invalid' })) vi.stubEnv(k, v);
  cloud = await import('./awsStorage.js');
  tenants = await import('./identity.js');
  projects = await import('./projectStore.js');
  uploads = await import('./uploadStore.js');
  jobs = await import('./durableJobs.js');
  budget = await import('./cloudSpend.js');
});
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

beforeEach(() => {
  records.clear();
  blobs.clear();
  vi.spyOn(cloud.db, 'send').mockImplementation(async (cmd) => {
    if (cmd instanceof PutCommand) {
      const value = cmd.input.Item!;
      records.set(dbKey(value), structuredClone(value));
      return {};
    }
    if (cmd instanceof GetCommand) return { Item: records.get(dbKey(cmd.input.Key!)) };
    if (cmd instanceof QueryCommand) {
      const values = cmd.input.ExpressionAttributeValues!;
      return { Items: [...records.values()].filter((r) => r.pk === values[':pk'] && r.sk.startsWith(values[':prefix'])) };
    }
    throw new Error('Unexpected database call');
  });
  vi.spyOn(cloud.objects, 'send').mockImplementation(async (cmd) => {
    if (cmd instanceof PutObjectCommand) { blobs.set(cmd.input.Key!, String(cmd.input.Body)); return {}; }
    if (cmd instanceof GetObjectCommand && blobs.has(cmd.input.Key!)) return { Body: { transformToString: () => blobs.get(cmd.input.Key!) } };
    throw Object.assign(new Error('Missing'), { name: 'NoSuchKey' });
  });
});

it('scopes reads, updates, lists and raw CSV objects to the authenticated owner', async () => {
  const project = await as('alice', async () => {
    const result = await projects.createProject('Policy');
    if (!result.ok) throw new Error(result.error);
    expect(await projects.loadProject(result.data.id)).toEqual(result);
    expect((await uploads.saveRows(result.data.id, rows)).ok).toBe(true);
    expect(await uploads.loadRows(result.data.id)).toEqual(ok(rows));
    const big: Project = { ...result.data, pdfName: 'x'.repeat(310_000) };
    expect(await projects.saveProject(big)).toEqual(ok(true));
    expect(await projects.loadProject(big.id)).toEqual(ok(big));
    return result.data;
  });
  expect(blobs.get(`users/alice/uploads/${project.id}.json`)).toContain('private marker');
  expect(JSON.stringify([...records.values()])).not.toContain('private marker');
  for (const [key, body] of blobs) if (key.includes('/projects/')) expect(body).not.toContain('private marker');
  await as('bob', async () => {
    expect(await projects.listProjects()).toEqual(ok([]));
    expect(await projects.loadProject(project.id)).toMatchObject({ ok: false, kind: 'not_found' });
    expect(await projects.updateProject(project.id, ok)).toMatchObject({ ok: false, kind: 'not_found' });
    expect(await uploads.loadRows(project.id)).toMatchObject({ ok: false, kind: 'no_upload' });
  });
});

it('keeps a deleted cloud policy out of its owner’s list and rejects later updates', async () => {
  const project = await as('alice', () => projects.createProject('Policy'));
  if (!project.ok) throw new Error(project.error);
  const id = project.data.id;
  const remove = (entry: Project) => ok({ ...entry, deletedAt: '2026-12-08T00:00:00Z' });
  await as('bob', async () => expect(await projects.updateProject(id, remove)).toMatchObject({ ok: false, kind: 'not_found' }));
  await as('alice', async () => {
    expect(await projects.loadProject(id)).toEqual(project);
    expect((await projects.updateProject(id, remove)).ok).toBe(true);
    expect(await projects.listProjects()).toEqual(ok([]));
    expect(await projects.loadProject(id)).toMatchObject({ ok: false, kind: 'not_found' });
    expect(await projects.updateProject(id, ok)).toMatchObject({ ok: false, kind: 'not_found' });
    expect(await projects.saveProject(project.data)).toMatchObject({ ok: false, kind: 'not_found' });
  });
});

/** Fakes the job table and the Worker invocation; gives the invocation spy. */
function fakeJobTable() {
  const invoked = vi.spyOn(LambdaClient.prototype, 'send').mockImplementation(async () => ({ StatusCode: 202 }));
  const db = vi.mocked(cloud.db.send);
  const base = db.getMockImplementation()!;
  db.mockImplementation(async (command, ...args) => {
    if (command instanceof TransactWriteCommand) {
      for (const op of command.input.TransactItems!) {
        if (op.Put) records.set(dbKey(op.Put.Item!), op.Put.Item!);
        if (op.Update) Object.assign(records.get(dbKey(op.Update.Key!))!, { terminal: op.Update.ExpressionAttributeValues![':event'], phase: 'finished' });
        if (op.Delete) records.delete(dbKey(op.Delete.Key!));
      }
      return {};
    }
    if (command instanceof UpdateCommand) {
      const record = records.get(dbKey(command.input.Key!));
      if (!record || record.phase !== 'queued') throw Object.assign(new Error(), { name: 'ConditionalCheckFailedException' });
      record.phase = 'running';
      return { Attributes: record };
    }
    return base(command, ...args);
  });
  return invoked;
}

it('claims and finishes a dispatched job once, keeping input out of the invocation and events owner-scoped', async () => {
  const invoked = fakeJobTable();
  const queued = await as('alice', () => jobs.enqueueJob('reading', 'p1', { pages: ['policy'] }));
  if (!queued.ok) throw new Error(queued.error);
  const { id } = JSON.parse(Buffer.from((invoked.mock.calls.at(-1)![0] as InvokeCommand).input.Payload as Uint8Array).toString());
  expect(id).toBe(queued.data);
  expect(invoked.mock.calls.at(-1)![0].input).toMatchObject({ InvocationType: 'Event', FunctionName: 'worker' });
  expect(await as('bob', () => jobs.readCloudJob(id))).toBeUndefined();
  await expect(as('bob', () => jobs.requestCancel(id))).rejects.toThrow();
  const work = vi.fn<Parameters<typeof jobs.executeJob>[2]>(async (_kind, input, emit) => {
    expect(JSON.parse(input)).toEqual({ pages: ['policy'] });
    emit({ type: 'progress', message: 'Reading' });
  });
  await jobs.executeJob('alice', id, work);
  await jobs.executeJob('alice', id, work);
  expect(work).toHaveBeenCalledTimes(1);
  expect(await as('alice', () => jobs.readCloudJob(id))).toMatchObject({ status: 'done', events: [{ type: 'progress' }, { type: 'done' }] });
});

it.each([
  ['a failed AI call', { type: 'failed', kind: 'throttled', message: 'Busy' }, 'throttled'],
  ['an AI answer in the wrong format', { type: 'failed', kind: 'invalid_output', message: 'Bad' }, 'invalid_output'],
  ['a test run the AI cut short', { type: 'done', data: { runId: 'run-1' }, fault: 'timeout' }, 'timeout'],
] as const)('reports %s to the error alarm once, after saving how the job ended', async (_name, event, kind) => {
  fakeJobTable();
  const queued = await as('alice', () => jobs.enqueueJob('run', 'p1', {}));
  if (!queued.ok) throw new Error(queued.error);
  const work = vi.fn<Parameters<typeof jobs.executeJob>[2]>(async (_kind, _input, emit) => { emit({ ...event }); });
  await expect(jobs.executeJob('alice', queued.data, work)).rejects.toThrow(`Job run failed: ${kind}`);
  const saved = await as('alice', () => jobs.readCloudJob(queued.data));
  expect(saved?.status).toBe(event.type);
  expect(saved?.events.at(-1)).not.toHaveProperty('fault');
  // AWS retries a failed invocation; the job must not run or alarm again.
  await expect(jobs.executeJob('alice', queued.data, work)).resolves.toBeUndefined();
  expect(work).toHaveBeenCalledTimes(1);
});

it('reports a crashed job without putting its message in the log or the error', async () => {
  fakeJobTable();
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const queued = await as('alice', () => jobs.enqueueJob('pdf', 'p1', {}));
  if (!queued.ok) throw new Error(queued.error);
  const crash = jobs.executeJob('alice', queued.data, async () => { throw new TypeError('IC 900101-14-5678'); });
  await expect(crash).rejects.toThrow('Job pdf failed: worker');
  expect(logged.mock.calls).toEqual([['[civic-zero] Job pdf crashed: TypeError']]);
  logged.mockRestore();
});

it.each(['cancelled', 'empty_document', 'conflict', 'unapplied'])('does not raise the alarm for a job that ended %s', async (kind) => {
  fakeJobTable();
  const queued = await as('alice', () => jobs.enqueueJob('pdf', 'p1', {}));
  if (!queued.ok) throw new Error(queued.error);
  await jobs.executeJob('alice', queued.data, async (_kind, _input, emit) => { emit({ type: 'failed', kind, message: 'Not a fault' }); });
  expect(await as('alice', () => jobs.readCloudJob(queued.data))).toMatchObject({ status: 'failed', events: [{ type: 'failed', kind }] });
});

it('reserves all three budgets atomically, reconciles reported usage and fails closed on refusal', async () => {
  const send = vi.mocked(cloud.db.send).mockImplementation(async () => ({}));
  const result = await as('alice', () => budget.reserveSpend(250_000));
  if (!result.ok) throw new Error(result.error);
  const tx = send.mock.calls.at(-1)![0] as TransactWriteCommand;
  expect(tx.input.TransactItems!.map((t) => t.Update?.Key)).toEqual([
    { pk: 'GLOBAL', sk: 'SPEND' }, { pk: 'USER#alice', sk: 'SPEND' }, { pk: 'USER#alice', sk: 'SPEND#job-1' },
  ]);
  for (const op of tx.input.TransactItems!) expect(op.Update?.ConditionExpression).toContain('micros <= :room');
  await result.data(200_000);
  const settled = send.mock.calls.at(-1)![0] as TransactWriteCommand;
  expect(settled.input.TransactItems![0]!.Update?.ExpressionAttributeValues).toEqual({ ':delta': -50_000 });
  send.mockRejectedValueOnce(new TransactionCanceledException({ $metadata: {}, message: 'conditional', CancellationReasons: [{ Code: 'ConditionalCheckFailed' }] }));
  expect(await as('alice', () => budget.reserveSpend(250_000))).toMatchObject({ ok: false, kind: 'budget' });
});

it('makes settlement idempotent in JS and refunds 100% when settled to 0', async () => {
  const send = vi.mocked(cloud.db.send).mockImplementation(async () => ({}));
  const result = await as('alice', () => budget.reserveSpend(180_000));
  if (!result.ok) throw new Error(result.error);
  const callsAfterReserve = send.mock.calls.length;

  await result.data(0);
  expect(send.mock.calls.length).toBe(callsAfterReserve + 1);
  const refundTx = send.mock.calls.at(-1)![0] as TransactWriteCommand;
  expect(refundTx.input.TransactItems).toHaveLength(3);
  for (const op of refundTx.input.TransactItems!) {
    expect(op.Update?.ExpressionAttributeValues).toEqual({ ':delta': -180_000 });
  }

  // Calling settle a second time is a no-op and never double-refunds.
  await result.data(0);
  await result.data(50_000);
  expect(send.mock.calls.length).toBe(callsAfterReserve + 1);
});
