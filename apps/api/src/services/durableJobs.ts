import { randomUUID } from 'node:crypto';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { PutCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { fail, ok, type Result } from '@civic/core';
import { config } from '../config/env.js';
import { db, item, key, partition, readObject, TableName, writeObject } from './awsStorage.js';
import { identity, ownerId } from './identity.js';
import type { JobEvent, JobListener, JobState } from './jobService.js';

const lambda = new LambdaClient({ region: config.awsRegion });
const now = () => Math.floor(Date.now() / 1000);
const jobKey = (id: string) => `JOB#${id}`;
const lockKey = (projectId: string) => `LOCK#${projectId}`;
const inputPath = (id: string) => `jobs/${id}.json`;
export const durable = config.storage === 'aws';

export async function enqueueJob(kind: string, projectId: string, input: unknown): Promise<Result<string>> {
  const id = `j-${randomUUID()}`;
  const expires = now() + 86400;
  const deadline = now() + 960;

  try {
    await db.send(new TransactWriteCommand({ TransactItems: [
      { Put: { TableName, Item: { ...key(jobKey(id)), id, kind, projectId, startedAt: new Date().toISOString(), phase: 'queued', expires, deadline } } },
      { Put: { TableName, Item: { ...key(lockKey(projectId)), id, kind, deadline, expires },
        ConditionExpression: 'attribute_not_exists(pk) OR deadline < :now', ExpressionAttributeValues: { ':now': now() } } },
    ] }));
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'TransactionCanceledException') return fail('Another job is using this project. Try again.', 'conflict');
    throw cause;
  }
  try {
    await writeObject(inputPath(id), input);
    await lambda.send(new InvokeCommand({
      FunctionName: config.worker, InvocationType: 'Event', Payload: Buffer.from(JSON.stringify({ owner: ownerId(), id })),
    }));
  } catch {
    // An invocation acknowledgement may have been lost after the worker claimed the job.
    try {
      await finish(id, projectId, 'queued', { type: 'failed', kind: 'dispatch', message: 'Could not start the job. Please retry.' });
    } catch (cause) {
      if ((await item(jobKey(id)))?.phase === 'queued') throw cause;
    }
  }
  return ok(id);
}

export async function currentCloudJob(projectId: string, kind: string) {
  const lock = await item(lockKey(projectId));
  return lock && lock.kind === kind && lock.deadline >= now() ? lock.id as string : undefined;
}

const expired: JobEvent = { type: 'failed', kind: 'timeout', message: 'The worker timed out. Retry from the last saved round.' };
export async function readCloudJob(id: string): Promise<JobState | undefined> {
  const record = await item(jobKey(id));
  if (!record) return;
  const events = (await partition(`EVENT#${id}#`)).map((entry) => entry.event as JobEvent);
  if (record.terminal) events.push(record.terminal);
  else if (record.deadline < now()) events.push(expired);
  const last = events.at(-1);
  const status = last?.type === 'done' || last?.type === 'failed' ? last.type : 'running';
  return { id, projectId: record.projectId, kind: record.kind, startedAt: record.startedAt, events, status };
}

export async function requestCancel(id: string) {
  await db.send(new UpdateCommand({ TableName, Key: key(jobKey(id)), UpdateExpression: 'SET cancelled = :yes',
    ConditionExpression: 'attribute_exists(pk)', ExpressionAttributeValues: { ':yes': true } }));
}

// Failures of the system, not of what the officer gave it. Each one also fails the Worker's invocation, so the Lambda
// Errors alarm emails the team. Wrong files, conflicts and cancelled jobs stay out of it.
const ALERT_KINDS: ReadonlySet<string> = new Set([
  'worker', 'timeout', 'throttled', 'model_denied', 'auth_expired', 'invalid_output', 'max_tokens', 'budget', 'unknown',
]);

/** The kind of system failure a job ended with, or undefined when it worked or the cause was the officer's input. */
function faultOf(event: JobEvent): string | undefined {
  const kind = event.type === 'failed' ? event.kind : event.type === 'done' ? event.fault : undefined;
  return kind !== undefined && ALERT_KINDS.has(kind) ? kind : undefined;
}

export type ExecuteJob = (kind: string, input: string, emit: JobListener, signal: AbortSignal) => Promise<void>;

/** Runs one queued job and saves how it ended. After a system failure it then throws, so AWS counts the error; the retry
 * AWS makes finds the job finished and does nothing. */
export async function executeJob(owner: string, id: string, work: ExecuteJob) {
  const abort = new AbortController();
  await identity.run({ owner, operation: id, signal: abort.signal }, async () => {
    const claim = await db.send(new UpdateCommand({ TableName, Key: key(jobKey(id)), ReturnValues: 'ALL_NEW',
      ConditionExpression: 'phase = :queued AND deadline >= :finish', UpdateExpression: 'SET phase = :running',
      ExpressionAttributeValues: { ':queued': 'queued', ':running': 'running', ':finish': now() + 900 },
    })).catch((cause) => {
      if (cause instanceof Error && cause.name === 'ConditionalCheckFailedException') return undefined;
      throw cause;
    });
    const job = claim?.Attributes;
    if (!job) return;
    let sequence = 0;
    let pending = Promise.resolve();
    let terminal: JobEvent | undefined;
    const emit: JobListener = (event) => {
      if (terminal) return;
      if (event.type !== 'progress') { terminal = event; return; }
      const sk = `EVENT#${id}#${String(++sequence).padStart(6, '0')}`;
      pending = pending.then(async () => {
        await db.send(new PutCommand({ TableName, Item: { ...key(sk), expires: job.expires, event } }));
      });
      void pending.catch(() => abort.abort());
    };
    const timer = setInterval(() => {
      void item(jobKey(id)).then((state) => { if (state?.cancelled) abort.abort(); }, () => abort.abort());
    }, 1500);
    try {
      if (job.cancelled) abort.abort();
      abort.signal.throwIfAborted();
      await work(job.kind, await readObject(inputPath(id)), emit, abort.signal);
      await pending;
      terminal ??= { type: 'done' };
    } catch (cause) {
      // Only the error's name: its message could hold text from the officer's document.
      if (!abort.signal.aborted) console.error(`[civic-zero] Job ${job.kind} crashed: ${cause instanceof Error ? cause.name : 'unknown error'}`);
      terminal = { type: 'failed', kind: abort.signal.aborted ? 'cancelled' : 'worker', message: 'Job stopped. See the last saved result.' };
    } finally { clearInterval(timer); }
    const fault = faultOf(terminal);
    if (terminal.type === 'done') delete terminal.fault;
    await finish(id, job.projectId, 'running', terminal);
    if (fault) throw new Error(`Job ${job.kind} failed: ${fault}`);
  });
}

export function workerJobId() {
  return durable ? identity.getStore()?.operation : undefined;
}

export async function cancellationRequested() {
  const id = workerJobId();
  return id ? Boolean((await item(jobKey(id)))?.cancelled) : false;
}

async function finish(id: string, projectId: string, phase: 'running' | 'queued', event: JobEvent) {
  await db.send(new TransactWriteCommand({ TransactItems: [
    { Update: { TableName, Key: key(jobKey(id)), UpdateExpression: 'SET terminal = :event, phase = :finished',
      ConditionExpression: 'phase = :expected',
      ExpressionAttributeValues: { ':event': event, ':finished': 'finished', ':expected': phase } } },
    { Delete: { TableName, Key: key(lockKey(projectId)), ConditionExpression: 'id = :id', ExpressionAttributeValues: { ':id': id } } },
  ] }));
}
