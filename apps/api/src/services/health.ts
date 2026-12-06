import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { db, TableName } from './awsStorage.js';
import { access, mkdir, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { config } from '../config/env.js';

export async function readiness() {
  const datapack = await access(config.dataPackPath, constants.R_OK).then(() => true, () => false);
  if (config.storage === 'aws') {
    const storage = await db.send(new GetCommand({ TableName, Key: { pk: 'HEALTH', sk: 'READY' } })).then(() => true, () => false);
    return { datapack, storage };
  }
  const storage = await (async () => {
    await mkdir(config.dataDir, { recursive: true });
    await access(config.dataDir, constants.R_OK | constants.W_OK | constants.X_OK);
    return (await stat(config.dataDir)).isDirectory();
  })().catch(() => false);
  return { datapack, storage };
}
