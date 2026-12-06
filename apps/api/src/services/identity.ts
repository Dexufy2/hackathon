import { AsyncLocalStorage } from 'node:async_hooks';
import { join } from 'node:path';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { config } from '../config/env.js';

interface Identity { owner: string; operation: string; signal?: AbortSignal }
export const identity = new AsyncLocalStorage<Identity>();
export function ownerId() {
  const owner = identity.getStore()?.owner;
  if (owner && /^[a-zA-Z0-9_-]+$/.test(owner)) return owner;
  if (!owner && config.authMode === 'local') return 'local';
  throw new Error('Missing authenticated owner');
}

export function ownerDirectory() {
  return config.authMode === 'local' ? config.dataDir : join(config.dataDir, 'users', ownerId());
}

export const verifier = config.authMode === 'cognito' ? CognitoJwtVerifier.create({
  userPoolId: config.userPoolId, clientId: config.clientId, tokenUse: 'id',
}) : undefined;

export const authConfig = {
  enabled: Boolean(verifier), domain: config.hostedDomain, clientId: config.clientId, region: config.awsRegion, userPoolId: config.userPoolId,
};
