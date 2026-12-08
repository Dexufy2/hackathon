import { setTimeout as delay } from 'node:timers/promises';
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { randomUUID } from 'node:crypto';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { ok, fail } from '@civic/core';
import { config } from '../config/env.js';
import { db, item, key, TableName } from './awsStorage.js';
import { identity } from './identity.js';

async function transact(command: TransactWriteCommand) {
  for (let attempt = 0; ; attempt++) {
    try { return await db.send(command); }
    catch (cause) {
      const contention = cause instanceof TransactionCanceledException &&
        cause.CancellationReasons?.some(({ Code }) => Code === 'TransactionConflict');
      if (!contention || attempt >= 5) throw cause;
      await delay((1 + Math.random()) * 20 * 2 ** attempt);
    }
  }
}

// Integer microdollars avoid floating point comparisons in DynamoDB. Settlement refunds unused or failed reservations.
export async function reserveSpend(micros: number) {
  const operation = identity.getStore()?.operation;
  if (!operation) throw new Error('Missing spend scope');
  const accounts = [
    { Key: { pk: 'GLOBAL', sk: 'SPEND' }, cap: config.spendLimitUsd },
    { Key: key('SPEND'), cap: config.userLimitUsd },
    { Key: key(`SPEND#${operation}`), cap: config.runCostCapUsd },
  ];
  const updates = accounts.map(({ Key, cap }) => {
    const room = Math.floor(cap * 1e6) - micros;
    return { Update: { TableName, Key, UpdateExpression: 'ADD micros :amount',
      ConditionExpression: '(attribute_not_exists(micros) OR micros <= :room)',
      ExpressionAttributeValues: { ':amount': micros, ':room': room } } };
  });
  const exhausted = () => fail('An AI usage limit has been reached. Try a smaller request if possible, or contact your Civic Zero administrator.', 'budget');
  if (accounts.some(({ cap }) => micros > cap * 1e6)) return exhausted();
  try {
    await transact(new TransactWriteCommand({ TransactItems: updates, ClientRequestToken: randomUUID() }));
  } catch (cause) {
    if (cause instanceof TransactionCanceledException && cause.CancellationReasons?.some(({ Code }) => Code === 'ConditionalCheckFailed')) return exhausted();
    throw cause;
  }
  const settlementId = randomUUID();
  let settled = false;
  let settling: Promise<void> | undefined;
  return ok(async (actual: number) => {
    if (settled) return;
    if (settling) return settling;
    const clampedActual = Math.max(0, Math.ceil(actual));
    const delta = clampedActual - micros;
    settling = transact(new TransactWriteCommand({ ClientRequestToken: settlementId, TransactItems: accounts.map(({ Key }) => ({
      Update: { TableName, Key, UpdateExpression: 'ADD micros :delta', ExpressionAttributeValues: { ':delta': delta } },
    })) })).then(() => {
      settled = true;
    }).finally(() => {
      settling = undefined;
    });
    return settling;
  });
}

export async function userSpend() {
  const record = await item('SPEND');
  return { spentUsd: (record?.micros ?? 0) / 1e6, limitUsd: config.userLimitUsd };
}
