import assert from 'node:assert/strict';
import { mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Resolve outside the checkout so a missing module cannot leak in from the development node_modules.
const root = await mkdtemp(join(tmpdir(), 'civic-sam-'));
Object.assign(process.env, {
  NODE_ENV: 'production', AWS_LAMBDA_FUNCTION_NAME: 'smoke', AWS_EC2_METADATA_DISABLED: 'true',
  COGNITO_USER_POOL_ID: 'ap-southeast-5_smoke', COGNITO_CLIENT_ID: 'smoke', COGNITO_DOMAIN: 'https://login.example.invalid',
  CIVIC_TABLE: 'offline', CIVIC_DATA_BUCKET: 'offline',
});
try {
  for (const [folder, entry] of [['ApiFunction', 'lambda'], ['Worker', 'worker']]) {
    const dest = join(root, folder);
    await cp(new URL(`../.aws-sam/build/${folder}/`, import.meta.url), dest, { recursive: true });
    const { handler } = await import(pathToFileURL(join(dest, 'apps/api/dist', entry + '.js')));
    assert.equal(typeof handler, 'function');
    if (entry !== 'lambda') continue;
    const event = { httpMethod: 'GET', headers: { host: 'smoke.invalid' }, requestContext: { stage: 'prod', domainName: 'smoke.invalid' }, body: null, isBase64Encoded: false };
    const get = (path) => handler({ ...event, path }, {});
    assert.equal(JSON.parse((await get('/api/auth/config')).body).enabled, true);
    assert.ok(JSON.parse((await get('/api/datapack')).body).states.length);
    assert.equal((await get('/api/projects')).statusCode, 401);
  }
} finally { await rm(root, { recursive: true, force: true }); }
console.log('Both isolated SAM packages loaded. REST proxy public and protected routes passed.');
