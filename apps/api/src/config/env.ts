import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The only reader of process.env. Paths resolve from this file, so the API works from any working folder.

const repoEnvFile = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (existsSync(repoEnvFile)) process.loadEnvFile(repoEnvFile);

/** Reads one environment variable, falling back when it is missing or blank. */
function readEnv(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value ? value : fallback;
}

/** Reads a positive number from the environment; a missing value gives the fallback, and so does any other value, with one warning. */
function readPositiveNumber(name: string, fallback: number): number {
  const raw = readEnv(name, '');
  if (!raw) return fallback;
  const value = Number(raw);
  if (Number.isFinite(value) && value > 0) return value;
  console.warn(`[civic-zero] ${name} must be a positive number, such as 10. Using ${fallback} instead.`);
  return fallback;
}

function port(name: string, raw: string) {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error(`Invalid ${name}`);
  return value;
}

const production = process.env.NODE_ENV === 'production' || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
const host = readEnv('API_HOST', '127.0.0.1');
const authMode = readEnv('CIVIC_AUTH_MODE', production ? 'cognito' : 'local');
if (authMode !== 'cognito' && (authMode !== 'local' || production || !['127.0.0.1', '::1', 'localhost'].includes(host))) {
  throw new Error('Local authentication requires a development server on loopback.');
}
const storage = readEnv('CIVIC_STORAGE', process.env.AWS_LAMBDA_FUNCTION_NAME ? 'aws' : 'local');
if (!['local', 'aws'].includes(storage) || (storage === 'aws' && authMode !== 'cognito')) throw new Error('Invalid CIVIC_STORAGE');
function required(name: string, needed: boolean) {
  const value = readEnv(name, '');
  if (needed && !value) throw new Error(`Missing ${name}`);
  return value;
}
const originText = readEnv('ALLOWED_ORIGINS', readEnv('WEB_ORIGIN', `http://localhost:${port('WEB_PORT', readEnv('WEB_PORT', '5173'))}`));
const origins = originText.split(',').map((entry) => {
  const value = entry.trim();
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value || value.includes('*')) throw new Error('Invalid web origin');
  return value;
});
const guardrailId = readEnv('CIVIC_GUARDRAIL_ID', '');
export function credentialSource(env: NodeJS.ProcessEnv) {
  const source = env.AWS_CREDENTIAL_SOURCE?.trim();
  if (source === 'profile' || source === 'default') return source;
  if (source) throw new Error('Invalid AWS_CREDENTIAL_SOURCE');
  const workload = ['AWS_LAMBDA_FUNCTION_NAME', 'AWS_CONTAINER_CREDENTIALS_RELATIVE_URI', 'AWS_CONTAINER_CREDENTIALS_FULL_URI',
    'AWS_WEB_IDENTITY_TOKEN_FILE', 'AWS_ACCESS_KEY_ID'].some((name) => Boolean(env[name]));
  return workload || (env.NODE_ENV === 'production' && !env.AWS_PROFILE?.trim()) ? 'default' : 'profile';
}

export const config = {
  host, origins, authMode, storage,
  webBundle: fileURLToPath(new URL('../../../web/dist/', import.meta.url)),
  serveWeb: readEnv('CIVIC_SERVE_WEB', production ? 'true' : 'false') === 'true',
  apiPort: port('API_PORT', readEnv('API_PORT', readEnv('PORT', '8787'))),
  credentialSource: credentialSource(process.env),
  userPoolId: required('COGNITO_USER_POOL_ID', authMode === 'cognito'),
  clientId: required('COGNITO_CLIENT_ID', authMode === 'cognito'),
  hostedDomain: required('COGNITO_DOMAIN', authMode === 'cognito'),
  table: required('CIVIC_TABLE', storage === 'aws'),
  bucket: required('CIVIC_DATA_BUCKET', storage === 'aws'),
  worker: readEnv('CIVIC_WORKER_NAME', ''),
  userLimitUsd: readPositiveNumber('CIVIC_USER_LIMIT_USD', 2),
  awsProfile: readEnv('AWS_PROFILE', 'civic-zero-sandbox-193'),
  awsRegion: readEnv('AWS_REGION', 'ap-southeast-5'),
  // reading reads the policy into rules (Reading and Prepare); it has its own tier so the reader's model can change alone.
  // Temporarily Sonnet 4.6: the AWS account now hosting the stacks still refuses Sonnet 5.5. Set it back to
  // 'global.anthropic.claude-sonnet-5-5' once that account can call it (autoToolChoiceModels already lists it).
  models: {
    reasoning: 'global.anthropic.claude-sonnet-4-6',
    reading: 'global.anthropic.claude-sonnet-4-6',
    fast: 'global.anthropic.claude-haiku-4-5-20251001-v1:0',
    sim: 'global.amazon.nova-2-lite-v1:0',
  },
  // USD per million tokens, list prices: Sonnet 4.6 $3 in / $15 out, Haiku 4.5 $1 in / $5 out, Nova 2 Lite $0.30 in / $2.50 out.
  // reading is priced at Sonnet 4.6 rates; Sonnet 5.5 lists lower ($2 in / $10 out), so the price stays safe when reading moves back to it.
  pricesPerMTok: { reasoning: { in: 3, out: 15 }, reading: { in: 3, out: 15 }, fast: { in: 1, out: 5 }, sim: { in: 0.30, out: 2.50 } },
  // Backup models, from another provider: a request whose tier model is down (throttled, refused or timed out) is sent
  // here instead, and the tier keeps using the backup for backupCooldownMs. sim has none: when the simulation's AI fails,
  // the simulator already keeps the code's own result for those citizens. Prices are the AWS list prices for ap-southeast-5.
  // Chosen by a blind comparison on the 3 sample policies (Dec 2026): Kimi K3 read more accurately than Sonnet 4.6.
  backups: {
    reasoning: { modelId: 'global.moonshotai.kimi-k3', price: { in: 3, out: 15 } },
    reading: { modelId: 'global.moonshotai.kimi-k3', price: { in: 3, out: 15 } },
    fast: { modelId: 'global.amazon.nova-2-lite-v1:0', price: { in: 0.41, out: 3.39 } },
  } as Partial<Record<'reasoning' | 'reading' | 'fast' | 'sim', { modelId: string; price: { in: number; out: number } }>>,
  backupCooldownMs: 60_000,
  // Models that reject Bedrock prompt cachePoints.
  noPromptCacheModels: ['global.moonshotai.kimi-k3'] as readonly string[],
  // Thinking models whose hidden reasoning shares the output limit: each request to them gets at least this many tokens.
  minOutputTokens: { 'global.moonshotai.kimi-k3': 16_000 } as Readonly<Record<string, number>>,
  // Models that refuse a forced tool call: requests to them let the model choose, and every prompt says to answer only by calling the tool.
  autoToolChoiceModels: ['global.anthropic.claude-sonnet-5-5'] as readonly string[],
  // CIVIC_DATA_DIR lets tests point the project store at a temp folder.
  dataDir: readEnv('CIVIC_DATA_DIR', fileURLToPath(new URL('../../.data', import.meta.url))),
  dataPackPath: fileURLToPath(new URL('../../data/datapack-my.json', import.meta.url)),
  // Total time limit (ms) for one AI request, including retries and waits (25 s on API Lambda, 90 s on Worker/local).
  aiTimeoutMs: readPositiveNumber('CIVIC_AI_TIMEOUT_MS', 90_000),
  runCostCapUsd: 1.0,
  // The app-wide AI budget: no Bedrock call starts once the estimated spend in spend.json reaches it.
  spendLimitUsd: readPositiveNumber('CIVIC_SPEND_LIMIT_USD', 10),
  aiConcurrency: 3,
  // Bedrock guardrail, passed on every Converse call (bedrockService). The stack sets the id and version; with no id,
  // or CIVIC_GUARDRAIL=off, calls go without it (local development, or a deploy staged before the guardrail exists).
  guardrail: {
    id: guardrailId,
    version: readEnv('CIVIC_GUARDRAIL_VERSION', '1'),
    enabled: Boolean(guardrailId) && readEnv('CIVIC_GUARDRAIL', 'on') === 'on',
  },
} as const;
