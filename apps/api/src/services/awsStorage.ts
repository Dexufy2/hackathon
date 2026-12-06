import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, type QueryCommandInput } from '@aws-sdk/lib-dynamodb';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config } from '../config/env.js';
import { ownerId } from './identity.js';

export const db = DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.awsRegion }), {
  marshallOptions: { removeUndefinedValues: true },
});
export const objects = new S3Client({ region: config.awsRegion });
export const TableName = config.table;
export const key = (sk: string) => ({ pk: `USER#${ownerId()}`, sk });

export async function item(sk: string) {
  return (await db.send(new GetCommand({ TableName, Key: key(sk), ConsistentRead: true }))).Item;
}

export async function partition(prefix: string, attribute?: string) {
  const items = [];
  let cursor: QueryCommandInput['ExclusiveStartKey'];
  do {
    const page = await db.send(new QueryCommand({
      TableName, KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
      ExpressionAttributeValues: { ':pk': key('').pk, ':prefix': prefix },
      ...(attribute && { ProjectionExpression: '#field', ExpressionAttributeNames: { '#field': attribute } }),
      ConsistentRead: true, ExclusiveStartKey: cursor,
    }));
    items.push(...(page.Items ?? []));
    cursor = page.LastEvaluatedKey;
  } while (cursor);
  return items;
}

export async function writeObject(path: string, value: unknown) {
  await objects.send(new PutObjectCommand({
    Bucket: config.bucket, Key: `users/${ownerId()}/${path}`, Body: JSON.stringify(value),
    ...(!path.startsWith('projects/') && { Tagging: 'retention=temporary' }),
    ContentType: 'application/json', ServerSideEncryption: 'AES256',
  }));
}

export async function readObject(path: string) {
  const response = await objects.send(new GetObjectCommand({ Bucket: config.bucket, Key: `users/${ownerId()}/${path}` }));
  if (!response.Body) throw new Error('Missing object body');
  return response.Body.transformToString();
}
