import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const temp = await mkdtemp(join(tmpdir(), 'civic-smoke-'));
const dist = new URL('../apps/api/dist/', import.meta.url);
const data = join(temp, 'data');
const listener = createServer().listen(0, '127.0.0.1');
await once(listener, 'listening');
const { port } = listener.address();
await new Promise((resolve) => listener.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const pool = 'ap-southeast-5_smoke';
const issuer = `https://cognito-idp.ap-southeast-5.amazonaws.com/${pool}`;
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'offline-key', use: 'sig', alg: 'RS256' };
// Seed only the test process's verifier with our public key. Its normal signature and claims checks still run.
const preload = join(temp, 'preload.mjs');
await writeFile(preload, `import { verifier } from ${JSON.stringify(new URL('services/identity.js', dist).href)};\nverifier.cacheJwks(${JSON.stringify({ keys: [jwk] })});\n`);
function token(sub, audience = 'smoke') {
  const enc = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const jwt = [enc({ kid: jwk.kid, alg: 'RS256' }), enc({ iss: issuer, sub, aud: audience, token_use: 'id', exp: Date.now() / 1000 + 300 })].join('.');
  return jwt + '.' + sign('sha256', Buffer.from(jwt), privateKey).toString('base64url');
}
const child = spawn(process.execPath, ['--import', preload, fileURLToPath(new URL('main.js', dist))], {
  cwd: temp, stdio: 'inherit', env: { PATH: process.env.PATH, NODE_ENV: 'production', PORT: String(port),
    CIVIC_DATA_DIR: data, CIVIC_STORAGE: 'local', COGNITO_USER_POOL_ID: pool, COGNITO_CLIENT_ID: 'smoke',
    COGNITO_DOMAIN: 'https://login.example.invalid', WEB_ORIGIN: origin, AWS_EC2_METADATA_DISABLED: 'true' },
});
const exited = once(child, 'exit');
const get = (path, options) => fetch(origin + path, { signal: AbortSignal.timeout(5000), ...options });
const alice = { Authorization: token('alice'), Origin: origin };
const bob = { Authorization: token('bob'), Origin: origin };
try {
  let health;
  for (let retry = 0; retry < 100 && child.exitCode === null; retry++) {
    health = await get('/health').catch(() => undefined);
    if (health) break;
    await delay(100);
  }
  assert.equal(health?.status, 200);
  assert.deepEqual((await health.json()).checks, { datapack: true, storage: true });
  assert.ok((await (await get('/api/datapack')).json()).states.length > 0);
  assert.equal((await (await get('/api/auth/config')).json()).enabled, true);
  for (const path of ['/api/projects', '/api/jobs/missing', '/api/spend']) assert.equal((await get(path)).status, 401);
  assert.equal((await get('/api/projects', { headers: { Authorization: token('alice', 'wrong') } })).status, 401);
  const created = await get('/api/projects/example', { method: 'POST', headers: alice });
  assert.equal(created.status, 201);
  const example = await created.json();
  assert.ok(example.isExample && example.versions.length);
  assert.equal((await (await get('/api/projects', { headers: alice })).json())[0].id, example.id);
  assert.deepEqual(await (await get('/api/projects', { headers: bob })).json(), []);
  assert.equal((await get('/api/projects/' + example.id, { headers: bob })).status, 404);
  assert.equal((await get('/api/projects/example', { method: 'POST', headers: { ...alice, Origin: 'https://elsewhere.invalid' } })).status, 403);
  const page = await get('/projects/demo/prepare');
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  const asset = (await page.text()).match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(asset);
  assert.match((await get(asset)).headers.get('content-type'), /javascript/);
  assert.equal((await get('/api/missing', { headers: alice })).status, 404);
  await rename(data, join(temp, 'saved'));
  await writeFile(data, 'unavailable');
  const unhealthy = await get('/api/health');
  assert.equal(unhealthy.status, 503);
  assert.equal((await unhealthy.text()).includes(temp), false);
} finally {
  child.kill('SIGTERM');
  const timeout = setTimeout(() => child.kill('SIGKILL'), 12_000);
  const [code] = await exited;
  clearTimeout(timeout);
  await rm(temp, { recursive: true, force: true });
  assert.equal(code, 0, 'compiled server should stop cleanly');
}
console.log('Compiled production smoke passed, including two signed users, readiness, SPA assets and SIGTERM.');
