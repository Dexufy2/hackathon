import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import {
  fixtureCitizens, fixtureModel, generateStratifiedCitizens, runJourney,
  type AiCall, type Citizen, type DataPack, type Journey,
} from '@civic/core';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDataPack } from '../dataPackService.js';
import { setSendForTests } from '../bedrockService.js';
import {
  BATCH_SIZE, SIM_MAX_TOKENS, mergeSimulation, simulateCitizens, type SimulatedCase, type SimulatedCitizen,
} from './citizenSimulator.js';

// Keep local spend ledger in memory so tests never touch disk.
const ledger = vi.hoisted(() => {
  vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
  return { totalUsd: 0 };
});
vi.mock('../spendLedger.js', () => ({
  spentSoFar: vi.fn(async () => ({ ok: true, data: ledger.totalUsd })),
  recordSpend: vi.fn(async (usd: number) => {
    ledger.totalUsd += usd;
    return { ok: true, data: ledger.totalUsd };
  }),
}));

let dataPack: DataPack;

beforeAll(async () => {
  const loaded = await loadDataPack();
  if (!loaded.ok) throw new Error(loaded.error);
  dataPack = loaded.data;
});

beforeEach(() => {
  ledger.totalUsd = 0;
});

afterEach(() => {
  setSendForTests();
});

/** Extracts citizen IDs listed in a batch prompt (`- id=CZ-... | ...`). */
function idsFromPrompt(input: ConverseCommandInput): string[] {
  const blocks = input.messages?.[0]?.content ?? [];
  const text = blocks.filter((b) => 'text' in b && typeof b.text === 'string').map((b) => b.text).join('\n');
  return [...text.matchAll(/^- id=([^\s|]+)/gm)].map((match) => match[1]!);
}

/** Builds a Converse toolUse reply for `simulate_citizens`. */
function simReply(
  citizens: unknown[],
  stopReason: ConverseCommandOutput['stopReason'] = 'tool_use',
  usage: ConverseCommandOutput['usage'] = { inputTokens: 2800, outputTokens: 1400, totalTokens: 4200 },
): ConverseCommandOutput {
  return {
    output: {
      message: {
        role: 'assistant',
        content: [{ toolUse: { toolUseId: 't-sim', name: 'simulate_citizens', input: { citizens } as never } }],
      },
    },
    stopReason,
    usage,
    metrics: { latencyMs: 10 },
    $metadata: {},
  };
}

/** Generates `count` deterministic OpenDOSM stratified citizens evaluated with runJourney. */
function makeStratifiedCases(count = 100): SimulatedCase[] {
  const model = fixtureModel(['app']);
  const citizens = generateStratifiedCitizens({
    dataPack,
    states: ['SWK', 'SBH', 'SGR'],
    seed: 'sim-test-project',
    version: 1,
    count,
    round: 1,
  });
  return citizens.map((citizen) => ({ citizen, journey: runJourney(model, 1, citizen) }));
}

describe('simulateCitizens', () => {
  it('processes 100 citizens in 10 batches of 10 with concurrency <= 3, progress events, and preserves immutable facts & excluded/blocked outcomes', async () => {
    const model = fixtureModel(['app']);
    const baseCases = makeStratifiedCases(100);
    const snapshotBefore = structuredClone(baseCases);

    let inFlight = 0;
    let peakInFlight = 0;
    const batchSizes: number[] = [];

    const send = vi.fn(async (input: ConverseCommandInput) => {
      inFlight += 1;
      peakInFlight = Math.max(peakInFlight, inFlight);
      expect(input.modelId).toBe('global.amazon.nova-2-lite-v1:0');
      expect(input.inferenceConfig).toEqual({ maxTokens: SIM_MAX_TOKENS });
      expect(JSON.stringify(input)).not.toContain('cachePoint');

      const ids = idsFromPrompt(input);
      batchSizes.push(ids.length);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;

      return simReply(ids.map((id) => ({
        citizenId: id,
        name: `Enriched ${id}`,
        story: `Realistic lived story for ${id} matching OpenDOSM profile.`,
        practicalBarriers: ['Needs transport to nearest district office'],
        // Intentionally suggest procedural_barrier on everyone to prove excluded/blocked are NEVER overridden!
        assessment: 'deterministic_ok',
        clauseId: '10',
      })));
    });
    setSendForTests(send);

    const progress: [number, number][] = [];
    const output = await simulateCitizens({
      model,
      cases: baseCases,
      onProgress: (completed, total) => progress.push([completed, total]),
    });

    expect(send).toHaveBeenCalledTimes(10);
    expect(batchSizes).toEqual(Array(10).fill(BATCH_SIZE));
    expect(peakInFlight).toBeLessThanOrEqual(3);
    expect(output.simulatedCount).toBe(100);
    expect(output.fallbackCount).toBe(0);
    expect(output.calls).toHaveLength(10);
    expect(output.cases).toHaveLength(100);

    // Progress is strictly monotonic and ends at (100, 100).
    expect(progress).toHaveLength(10);
    expect(progress.at(-1)).toEqual([100, 100]);
    for (let i = 1; i < progress.length; i += 1) {
      expect(progress[i]![0]).toBeGreaterThan(progress[i - 1]![0]);
      expect(progress[i]![1]).toBe(100);
    }

    // Verify names & stories enriched while OpenDOSM facts, profile, metadata, and outcomes stay intact.
    for (let i = 0; i < 100; i += 1) {
      const before = snapshotBefore[i]!;
      const after = output.cases[i]!;
      expect(after.citizen.id).toBe(before.citizen.id);
      expect(after.citizen.name).toBe(`Enriched ${before.citizen.id}`);
      expect(after.citizen.story).toContain(`Realistic lived story for ${before.citizen.id}`);
      expect(after.citizen.facts).toEqual(before.citizen.facts);
      expect(after.citizen.profile).toEqual(before.citizen.profile);
      expect(after.citizen.origin).toBe('stratified');
      expect(after.citizen.round).toBe(1);
      expect(after.citizen.createdInVersion).toBe(1);
      expect(after.journey.outcome).toBe(before.journey.outcome);
      expect(after.journey.simulation).toEqual({
        practicalBarriers: ['Needs transport to nearest district office'],
        clauseIds: ['10'],
        flag: 'none',
      });
    }
  });

  it('refines route_open for validated procedural_barrier and unclear_clause, drops hallucinated clauseIds, and never overrides excluded/blocked', async () => {
    const model = fixtureModel(['app']);
    const allCases = makeStratifiedCases(100);

    const routeOpenCases = allCases.filter((c) => c.journey.outcome === 'route_open').slice(0, 3);
    const excludedCase = allCases.find((c) => c.journey.outcome === 'excluded')!;
    const blockedCase = allCases.find((c) => c.journey.outcome === 'blocked')!;
    expect(routeOpenCases).toHaveLength(3);
    expect(excludedCase).toBeDefined();
    expect(blockedCase).toBeDefined();

    const selected = [...routeOpenCases, excludedCase, blockedCase];
    const [openBarrier, openUnclear, openHallucinated] = routeOpenCases as [SimulatedCase, SimulatedCase, SimulatedCase];

    setSendForTests(vi.fn(async () => simReply([
      {
        citizenId: openBarrier.citizen.id,
        name: 'Pak Ali',
        story: 'Works cash-in-hand fishing in Mukah.',
        practicalBarriers: ['Informal cash income with no payslip', 'Old Android phone cannot install MyDigital ID'],
        assessment: 'procedural_barrier',
        clauseId: '10',
        reasoning: 'Cannot complete digital acknowledgement without a compatible smartphone.',
      },
      {
        citizenId: openUnclear.citizen.id,
        name: 'Kak Siti',
        story: 'Runs a seasonal kuih stall with fluctuating earnings.',
        practicalBarriers: ['Irregular monthly income'],
        assessment: 'unclear_clause',
        clauseId: '4',
        reasoning: 'Clause 4 does not specify how seasonal informal income is averaged.',
      },
      {
        citizenId: openHallucinated.citizen.id,
        name: 'Ah Chong',
        story: 'Works at a workshop in Kuching.',
        practicalBarriers: ['Queue at counter'],
        assessment: 'procedural_barrier',
        clauseId: '999', // Hallucinated clause ID -> MUST be dropped and NOT refine outcome!
        reasoning: 'Invented clause 999.',
      },
      {
        citizenId: excludedCase.citizen.id,
        name: 'Encik Rahman',
        story: 'Earns above the threshold in Petaling Jaya.',
        practicalBarriers: ['No payslip copy'],
        assessment: 'procedural_barrier',
        clauseId: '10',
        reasoning: 'Even if flagged, deterministic excluded must NEVER change.',
      },
      {
        citizenId: blockedCase.citizen.id,
        name: 'Puan Mary',
        story: 'Lives in rural Kapit without internet.',
        practicalBarriers: ['No mobile coverage'],
        assessment: 'unclear_clause',
        clauseId: '10',
        reasoning: 'Deterministic blocked must NEVER be changed to unknown.',
      },
    ])));

    const output = await simulateCitizens({ model, cases: selected });
    expect(output.simulatedCount).toBe(5);
    expect(output.fallbackCount).toBe(0);

    // 1. route_open -> blocked (procedural_barrier)
    const resBarrier = output.cases[0]!;
    expect(resBarrier.journey.outcome).toBe('blocked');
    expect(resBarrier.journey.routeVia).toBeUndefined();
    expect(resBarrier.journey.blockedBy).toEqual({
      ruleId: 'sim:procedural:10',
      clauseId: '10',
      requirement: 'procedural_barrier',
    });
    expect(resBarrier.journey.steps.at(-1)).toMatchObject({
      clauseId: '10',
      ruleId: 'sim:procedural:10',
      result: 'fail',
    });
    expect(resBarrier.journey.simulation).toEqual({
      practicalBarriers: ['Informal cash income with no payslip', 'Old Android phone cannot install MyDigital ID'],
      clauseIds: ['10'],
      flag: 'procedural_barrier',
    });

    // 2. route_open -> unknown (unclear_clause)
    const resUnclear = output.cases[1]!;
    expect(resUnclear.journey.outcome).toBe('unknown');
    expect(resUnclear.journey.routeVia).toBeUndefined();
    expect(resUnclear.journey.unknownCause).toEqual({
      kind: 'policy_unclear',
      ruleId: 'sim:unclear:4',
      clauseId: '4',
    });
    expect(resUnclear.journey.steps.at(-1)).toMatchObject({
      clauseId: '4',
      ruleId: 'sim:unclear:4',
      result: 'unknown',
    });
    expect(resUnclear.journey.simulation).toEqual({
      practicalBarriers: ['Irregular monthly income'],
      unclearClauseNote: 'Clause 4 does not specify how seasonal informal income is averaged.',
      clauseIds: ['4'],
      flag: 'unclear_clause',
    });

    // 3. Hallucinated clauseId 999 dropped -> stays route_open with flag 'none'
    const resHallucinated = output.cases[2]!;
    expect(resHallucinated.journey.outcome).toBe('route_open');
    expect(resHallucinated.journey.blockedBy).toBeUndefined();
    expect(resHallucinated.journey.simulation).toEqual({
      practicalBarriers: ['Queue at counter'],
      clauseIds: [],
      flag: 'none',
    });

    // 4. Deterministic excluded NEVER overridden; only simulation attached
    const resExcluded = output.cases[3]!;
    expect(resExcluded.journey.outcome).toBe('excluded');
    expect(resExcluded.journey.blockedBy).toBeUndefined();
    expect(resExcluded.journey.steps).toEqual(excludedCase.journey.steps);
    expect(resExcluded.journey.simulation).toMatchObject({ flag: 'procedural_barrier', clauseIds: ['10'] });

    // 5. Deterministic blocked NEVER overridden; blockedBy preserved intact
    const resBlocked = output.cases[4]!;
    expect(resBlocked.journey.outcome).toBe('blocked');
    expect(resBlocked.journey.blockedBy).toEqual(blockedCase.journey.blockedBy);
    expect(resBlocked.journey.unknownCause).toBeUndefined();
    expect(resBlocked.journey.steps).toEqual(blockedCase.journey.steps);
    expect(resBlocked.journey.simulation).toMatchObject({ flag: 'unclear_clause', clauseIds: ['10'] });
  });

  it('recursively splits batches in half on max_tokens (10 -> 5 + 5 -> down to 1 with graceful fallback)', async () => {
    const model = fixtureModel(['app']);
    const cases = makeStratifiedCases(10);
    const seenSizes: number[] = [];
    const onSpend = vi.fn<(call: AiCall) => void>();

    setSendForTests(vi.fn(async (input: ConverseCommandInput) => {
      const ids = idsFromPrompt(input);
      seenSizes.push(ids.length);
      // Initial batch of 10 hits max_tokens -> splits to 5 + 5.
      // First 5 succeeds; second 5 keeps hitting max_tokens down to size 1 for its first item.
      if (ids.length === 10) return simReply([], 'max_tokens');
      if (ids.includes(cases[5]!.citizen.id)) return simReply([], 'max_tokens');
      return simReply(ids.map((id) => ({
        citizenId: id,
        name: `Split ${id}`,
        story: `Story for ${id}.`,
        practicalBarriers: [],
        assessment: 'deterministic_ok',
      })));
    }));

    const progress: [number, number][] = [];
    const output = await simulateCitizens({
      model,
      cases,
      onSpend,
      onProgress: (completed, total) => progress.push([completed, total]),
    });

    // 10 -> [5 (ok), 5 (max_tokens -> 2 (max_tokens -> 1 (fallback), 1 (ok)), 3 (ok))]
    expect(seenSizes).toEqual([10, 5, 5, 2, 1, 1, 3]);
    expect(output.simulatedCount).toBe(9);
    expect(output.fallbackCount).toBe(1);
    expect(progress.at(-1)).toEqual([10, 10]);
    // Citizen 5 (single-item max_tokens) kept its exact deterministic citizen & journey without crashing.
    expect(output.cases[5]).toEqual(cases[5]);
    // Other 9 citizens were enriched.
    expect(output.cases[0]!.citizen.name).toBe(`Split ${cases[0]!.citizen.id}`);
    expect(output.cases[6]!.citizen.name).toBe(`Split ${cases[6]!.citizen.id}`);
    // All 4 billed max_tokens attempts (size 10, 5, 2, 1) were reported through onSpend.
    expect(onSpend).toHaveBeenCalledTimes(4);
    expect(output.calls).toHaveLength(3); // size 5, size 1, size 3
  });

  it('gracefully falls back when 1 batch throttles (90 simulated, 10 fallback, zero crash)', async () => {
    vi.useFakeTimers();
    try {
      const model = fixtureModel(['app']);
      const cases = makeStratifiedCases(100);
      const failedBatchId = cases[30]!.citizen.id; // Batch 4 (indices 30..39)

      setSendForTests(vi.fn(async (input: ConverseCommandInput) => {
        const ids = idsFromPrompt(input);
        if (ids.includes(failedBatchId)) {
          throw Object.assign(new Error('Too many requests'), { name: 'ThrottlingException' });
        }
        return simReply(ids.map((id) => ({
          citizenId: id,
          name: `OK ${id}`,
          story: `Lived story for ${id}.`,
          practicalBarriers: [],
          assessment: 'deterministic_ok',
        })));
      }));

      const pending = simulateCitizens({ model, cases });
      await vi.runAllTimersAsync();
      const output = await pending;
      expect(output.simulatedCount).toBe(90);
      expect(output.fallbackCount).toBe(10);
      expect(output.calls).toHaveLength(9);
      // Failed batch 30..39 kept exact deterministic data
      for (let i = 30; i < 40; i += 1) {
        expect(output.cases[i]).toEqual(cases[i]);
      }
      // Remaining 90 enriched
      expect(output.cases[0]!.citizen.name).toBe(`OK ${cases[0]!.citizen.id}`);
      expect(output.cases[99]!.citizen.name).toBe(`OK ${cases[99]!.citizen.id}`);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops starting new batches when beforeCall returns a stop (e.g. cancelled) and falls back cleanly', async () => {
    const model = fixtureModel(['app']);
    const cases = makeStratifiedCases(30);
    let callsStarted = 0;

    const send = vi.fn(async (input: ConverseCommandInput) => {
      const ids = idsFromPrompt(input);
      return simReply(ids.map((id) => ({
        citizenId: id,
        name: `Run ${id}`,
        story: `Story ${id}.`,
        practicalBarriers: [],
        assessment: 'deterministic_ok',
      })));
    });
    setSendForTests(send);

    const output = await simulateCitizens({
      model,
      cases,
      beforeCall: () => {
        callsStarted += 1;
        return callsStarted > 1 ? { ok: false, error: 'Cancelled', kind: 'cancelled' } : undefined;
      },
    });

    expect(send).toHaveBeenCalledTimes(1);
    expect(output.simulatedCount).toBe(10);
    expect(output.fallbackCount).toBe(20);
  });

  it('keeps a full 100-citizen Nova 2 Lite simulation well under $0.10 with exact AWS DynamoDB spend ledger reconciliation', async () => {
    vi.resetModules();
    vi.stubEnv('CIVIC_AUTH_MODE', 'cognito');
    vi.stubEnv('CIVIC_STORAGE', 'aws');
    vi.stubEnv('CIVIC_TABLE', 'state');
    vi.stubEnv('CIVIC_DATA_BUCKET', 'bucket');
    vi.stubEnv('COGNITO_USER_POOL_ID', 'ap-southeast-5_test');
    vi.stubEnv('COGNITO_CLIENT_ID', 'client');
    vi.stubEnv('COGNITO_DOMAIN', 'https://test.invalid');
    vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
    vi.stubEnv('CIVIC_USER_LIMIT_USD', '2');

    const { TransactionCanceledException } = await import('@aws-sdk/client-dynamodb');
    const { TransactWriteCommand } = await import('@aws-sdk/lib-dynamodb');

    try {
      const awsStorage = await import('../awsStorage.js');
      const awsBedrock = await import('../bedrockService.js');
      const { identity } = await import('../identity.js');
      const { simulateCitizens: awsSimulate } = await import('./citizenSimulator.js');

      const balances = new Map<string, number>();
      const seenTokens = new Set<string>();
      let peakRunMicros = 0;

      vi.spyOn(awsStorage.db, 'send').mockImplementation(async (cmd) => {
        if (!(cmd instanceof TransactWriteCommand)) return {};
        const token = cmd.input.ClientRequestToken;
        if (token && seenTokens.has(token)) return {};
        const items = cmd.input.TransactItems ?? [];
        for (const item of items) {
          const update = item.Update;
          if (!update?.Key) continue;
          const k = `${update.Key.pk}|${update.Key.sk}`;
          const current = balances.get(k) ?? 0;
          const room = update.ExpressionAttributeValues?.[':room'] as number | undefined;
          if (room !== undefined && current > room) {
            throw new TransactionCanceledException({
              $metadata: {},
              message: 'Budget cap reached',
              CancellationReasons: [{ Code: 'ConditionalCheckFailed' }],
            });
          }
        }
        for (const item of items) {
          const update = item.Update;
          if (!update?.Key) continue;
          const k = `${update.Key.pk}|${update.Key.sk}`;
          const delta = (update.ExpressionAttributeValues?.[':amount'] ?? update.ExpressionAttributeValues?.[':delta'] ?? 0) as number;
          const next = (balances.get(k) ?? 0) + delta;
          balances.set(k, next);
          if (String(update.Key.sk).startsWith('SPEND#')) {
            peakRunMicros = Math.max(peakRunMicros, next);
          }
        }
        if (token) seenTokens.add(token);
        return {};
      });

      const model = fixtureModel(['app']);
      const cases = makeStratifiedCases(100);

      // Realistic Nova 2 Lite token counts per 10-citizen batch: 2,800 input / 1,400 output tokens.
      awsBedrock.setSendForTests(vi.fn(async (input: ConverseCommandInput) => {
        expect(input.modelId).toBe('global.amazon.nova-2-lite-v1:0');
        const ids = idsFromPrompt(input);
        return simReply(
          ids.map((id) => ({
            citizenId: id,
            name: `Simulated ${id}`,
            story: `Realistic OpenDOSM-backed Malaysian story for ${id}.`,
            practicalBarriers: [],
            assessment: 'deterministic_ok',
          })),
          'tool_use',
          { inputTokens: 2800, outputTokens: 1400, totalTokens: 4200 },
        );
      }));

      const result = await identity.run({ owner: 'alice', operation: 'job-sim-100' }, () =>
        awsSimulate({ model, cases }),
      );

      expect(result.simulatedCount).toBe(100);
      expect(result.fallbackCount).toBe(0);
      expect(result.calls).toHaveLength(10);

      // Exact Nova 2 Lite cost: 10 batches * ((2800/1e6)*$0.41 + (1400/1e6)*$3.39) = 10 * $0.005894 = $0.05894
      const reportedCostUsd = result.calls.reduce((sum, call) => sum + call.costUsd, 0);
      const settledRunUsd = (balances.get('USER#alice|SPEND#job-sim-100') ?? 0) / 1e6;
      const settledUserUsd = (balances.get('USER#alice|SPEND') ?? 0) / 1e6;
      const settledGlobalUsd = (balances.get('GLOBAL|SPEND') ?? 0) / 1e6;
      const peakRunUsd = peakRunMicros / 1e6;

      expect(reportedCostUsd).toBeCloseTo(0.05894, 6);
      expect(reportedCostUsd).toBeLessThan(0.10);
      // AWS spend ledger matches actual cost with zero leak across run, user, and global counters!
      expect(settledRunUsd).toBeCloseTo(reportedCostUsd, 6);
      expect(settledUserUsd).toBeCloseTo(reportedCostUsd, 6);
      expect(settledGlobalUsd).toBeCloseTo(reportedCostUsd, 6);
      expect(peakRunUsd).toBeLessThan(0.10);
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
      vi.stubEnv('CIVIC_SPEND_LIMIT_USD', '10');
      vi.resetModules();
    }
  });
});

describe('mergeSimulation on a journey that assumed who is covered', () => {
  const vehicle = fixtureModel(['app']);
  vehicle.rules = vehicle.rules.map((rule) => (rule.kind === 'eligibility' ? { ...rule, unchecked: ['Vehicle ownership'] } : rule));
  const known = new Set(vehicle.clauses.map((clause) => clause.id));
  const assumed = { ruleId: 'R4', clauseId: '4', unchecked: ['Vehicle ownership'] };

  /** Runs one Appendix A citizen through the vehicle model, as the run does before simulating. */
  function caseOf(id: string): SimulatedCase {
    const citizen = fixtureCitizens().find((c) => c.id === id) as Citizen;
    return { citizen, journey: runJourney(vehicle, 1, citizen) };
  }

  /** The AI's answer for one citizen, with the given assessment at clause 10. */
  function answer(id: string, assessment: SimulatedCitizen['assessment']): SimulatedCitizen {
    return { citizenId: id, name: 'Pak Ali', story: 'Lives far from town.', practicalBarriers: ['No internet at home'], assessment, clauseId: '10', reasoning: 'Has no internet to acknowledge online.' };
  }

  it('turns a practical barrier into Blocked when every checkable step passed, keeping what was assumed', () => {
    const base = caseOf('H1');
    expect(base.journey).toMatchObject({ outcome: 'unknown', unknownCause: { kind: 'not_checkable' }, assumed });
    const { journey } = mergeSimulation(base, answer('H1', 'procedural_barrier'), known);
    expect(journey).toMatchObject({ outcome: 'blocked', assumed, simulation: { flag: 'procedural_barrier', clauseIds: ['10'] } });
    expect(journey.blockedBy).toEqual({ ruleId: 'sim:procedural:10', clauseId: '10', requirement: 'procedural_barrier' });
    expect(journey).not.toHaveProperty('unknownCause');
    expect(journey).not.toHaveProperty('routeVia');
    expect(journey.steps.at(-1)).toMatchObject({ ruleId: 'sim:procedural:10', result: 'fail', detail: 'Has no internet to acknowledge online.' });
  });

  it('keeps an assumed journey Unclear when the barrier is on the clause whose coverage it assumed', () => {
    const base = caseOf('H1');
    const onCoverage = { ...answer('H1', 'procedural_barrier'), clauseId: '4', reasoning: 'Has no personal diesel vehicle.' };
    const { journey } = mergeSimulation(base, onCoverage, known);
    expect(journey).toEqual({ ...base.journey, simulation: expect.objectContaining({ flag: 'procedural_barrier', clauseIds: ['4'] }) });
  });

  it('only notes an unclear clause, leaving the journey Unclear for the data limit', () => {
    const base = caseOf('H1');
    const { journey } = mergeSimulation(base, answer('H1', 'unclear_clause'), known);
    expect(journey).toEqual({ ...base.journey, simulation: expect.objectContaining({ flag: 'unclear_clause' }) });
  });

  it('never overrides a later deterministic block or missing fact on an assumed journey', () => {
    for (const id of ['H2', 'H4']) {
      const base = caseOf(id);
      const { journey } = mergeSimulation(base, answer(id, 'procedural_barrier'), known);
      expect(journey).toEqual({ ...base.journey, simulation: expect.objectContaining({ flag: 'procedural_barrier' }) });
    }
    expect(caseOf('H2').journey.outcome).toBe('blocked');
    expect(caseOf('H4').journey.unknownCause?.kind).toBe('citizen_fact');
  });

  it('never overrides a data-limit Unclear that assumed nothing', () => {
    const base = caseOf('H1');
    const { assumed: _dropped, ...unassumed } = base.journey;
    const { journey } = mergeSimulation({ ...base, journey: unassumed }, answer('H1', 'procedural_barrier'), known);
    expect(journey.outcome).toBe('unknown');
    expect(journey.unknownCause?.kind).toBe('not_checkable');
  });
});

// Sanity check: Citizen & Journey types stay assignable
const _typeCheck: Citizen['origin'] = 'stratified';
const _journeyCheck: Journey['simulation'] = { practicalBarriers: [], clauseIds: [], flag: 'none' };
void _typeCheck;
void _journeyCheck;
