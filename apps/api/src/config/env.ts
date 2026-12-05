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

export const config = {
  apiPort: Number(readEnv('API_PORT', '8787')),
  webOrigin: `http://localhost:${readEnv('WEB_PORT', '5173')}`,
  awsProfile: readEnv('AWS_PROFILE', 'civic-zero'),
  awsRegion: readEnv('AWS_REGION', 'ap-southeast-5'),
  models: {
    reasoning: 'global.anthropic.claude-sonnet-4-6',
    fast: 'global.anthropic.claude-haiku-4-5-20251001-v1:0',
  },
  // USD per million tokens, list prices: Sonnet 4.6 $3 in / $15 out, Haiku 4.5 $1 in / $5 out.
  pricesPerMTok: { reasoning: { in: 3, out: 15 }, fast: { in: 1, out: 5 } },
  // CIVIC_DATA_DIR lets tests point the project store at a temp folder.
  dataDir: readEnv('CIVIC_DATA_DIR', fileURLToPath(new URL('../../.data', import.meta.url))),
  dataPackPath: fileURLToPath(new URL('../../data/datapack-my.json', import.meta.url)),
  runCostCapUsd: 1.0,
  // The app-wide AI budget: no Bedrock call starts once the estimated spend in spend.json reaches it.
  spendLimitUsd: readPositiveNumber('CIVIC_SPEND_LIMIT_USD', 10),
  aiConcurrency: 3,
} as const;
