import { z } from 'zod';
import { callForJson, type ModelTier } from '../src/services/bedrockService.js';

// Live smoke test: asks each model tier for a greeting and prints model, tokens, latency and cost.
// Run from the repo root: npx tsx apps/api/scripts/smokeBedrock.ts

const GreetingSchema = z.object({ greeting: z.string() });

/** Asks one tier for a greeting and prints one line about the call; returns false when it fails. */
async function smokeTier(tier: ModelTier): Promise<boolean> {
  const r = await callForJson({
    purpose: 'smoke test', tier, schema: GreetingSchema, toolName: 'give_greeting', maxTokens: 200,
    system: 'You are a friendly assistant for Malaysian policy officers.',
    prompt: 'Greet a policy officer in one short sentence.',
  });
  if (!r.ok) {
    console.log(`${tier}: FAILED (${r.kind ?? 'unknown'}) ${r.error}`);
    return false;
  }
  const { call, data } = r.data;
  console.log(`${tier}: ${call.modelId} | tokens ${call.inputTokens} in / ${call.outputTokens} out | ${call.latencyMs} ms | $${call.costUsd.toFixed(6)} | "${data.greeting}"`);
  return true;
}

const results = [await smokeTier('reasoning'), await smokeTier('fast')];
if (results.includes(false)) process.exitCode = 1;
