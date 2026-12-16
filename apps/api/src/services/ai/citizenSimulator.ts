import { z } from 'zod';
import type {
  AiCall, Citizen, ClauseId, Journey, JourneyStep, PolicyModel, SimulationNote,
} from '@civic/core';
import { runLimits } from '../appSettings.js';
import { callForJson } from '../bedrockService.js';
import { CITIZEN_SIMULATOR_SYSTEM } from './prompts.js';

// Batched Nova 2 Lite citizen simulator. Runs strictly after deterministic runJourney on public
// OpenDOSM stratified citizens (100 citizens = 10 × 10 batches, concurrency <= 3). Enriches names
// and realistic lived stories and flags practical/procedural barriers or ambiguous clauses without
// ever altering OpenDOSM facts or overriding deterministic excluded/blocked/unknown outcomes. A journey
// left unknown only because it assumed who is covered passed every check, so a practical barrier blocks it.

export interface SimulatedCase { citizen: Citizen; journey: Journey }

export interface SimulateBatchInput {
  model: PolicyModel;
  cases: SimulatedCase[];
  onProgress?: (completed: number, total: number) => void;
  beforeCall?: () => { ok: false; error: string; kind?: string } | undefined;
  onSpend?: (call: AiCall) => void;
}

export interface SimulateBatchOutput {
  cases: SimulatedCase[];
  calls: AiCall[];
  simulatedCount: number;
  fallbackCount: number;
}

export const BATCH_SIZE = 10;
export const SIM_MAX_TOKENS = 4096;
const SIM_CONCURRENCY = Math.max(1, Math.min(3, runLimits.aiConcurrency));

const SimulatedCitizenSchema = z.object({
  citizenId: z.string(),
  name: z.string().min(1),
  story: z.string().min(1),
  practicalBarriers: z.array(z.string()).max(4),
  assessment: z.enum(['deterministic_ok', 'procedural_barrier', 'unclear_clause']),
  clauseId: z.string().optional(),
  reasoning: z.string().optional(),
});

const BatchSimulationSchema = z.object({
  citizens: z.array(SimulatedCitizenSchema),
});

export type SimulatedCitizen = z.infer<typeof SimulatedCitizenSchema>;
interface IndexedCase { index: number; item: SimulatedCase }

/** Formats a citizen's fact lookup cleanly. */
function factValue(citizen: Citizen, key: string): string | number | boolean | undefined {
  return citizen.facts.find((fact) => fact.key === key)?.value;
}

/** Summarises the deterministic journey outcome in one compact line. */
function describeDeterministicOutcome(journey: Journey): string {
  if (journey.outcome === 'route_open') {
    return journey.routeVia ? `route_open (via ${journey.routeVia})` : 'route_open';
  }
  if (journey.outcome === 'blocked' && journey.blockedBy) {
    return `blocked (clause ${journey.blockedBy.clauseId}, ${journey.blockedBy.requirement})`;
  }
  if (journey.outcome === 'unknown' && journey.unknownCause) {
    const detail = journey.unknownCause.clauseId
      ? `clause ${journey.unknownCause.clauseId}`
      : (journey.unknownCause.factKey ?? journey.unknownCause.kind);
    return `unknown (${detail})`;
  }
  return journey.outcome;
}

/** Formats one citizen's immutable OpenDOSM facts, profile, state context, and deterministic outcome. */
function describeCase({ citizen, journey }: SimulatedCase): string {
  const state = factValue(citizen, 'state') ?? 'unknown';
  const income = factValue(citizen, 'householdIncome');
  const age = factValue(citizen, 'age');
  const householdType = factValue(citizen, 'householdType');
  const children = factValue(citizen, 'eligibleChildren');
  const onList = factValue(citizen, 'onRecipientList');
  const appAccess = factValue(citizen, 'appAccess');
  const counterReachable = factValue(citizen, 'counterReachable');
  const hasHelper = factValue(citizen, 'hasHelper');
  const actsOnDay = factValue(citizen, 'actsOnDay');
  const p = citizen.profile;

  const parts: string[] = [
    `id=${citizen.id}`,
    `seedName="${citizen.name}"`,
    `state=${state}`,
    `income=${typeof income === 'number' ? `RM${income}` : String(income ?? 'unknown')}${p ? ` (p${p.incomePercentile})` : ''}`,
  ];
  if (p) {
    parts.push(
      `poverty=${p.povertyStatus}`,
      `belowMeanExp=${p.belowMeanExpenditure}`,
      `age=${age ?? 'unknown'} (${p.ageBand})`,
      `sex=${p.sex}`,
      `citizenship=${p.citizenship}`,
      `employment=${p.employmentStatus}`,
      `hasInternet=${p.hasInternet}`,
    );
  } else if (age !== undefined) {
    parts.push(`age=${age}`);
  }
  parts.push(
    `household=${householdType ?? 'unknown'}`,
    `children=${children ?? 'unknown'}`,
    `onList=${onList ?? 'unknown'}`,
    `app=${appAccess ?? 'unknown'}`,
    `counter=${counterReachable ?? 'unknown'}`,
    `helper=${hasHelper ?? 'unknown'}`,
    `timing=${actsOnDay ?? 'unknown'}`,
  );
  if (p?.stateContext) {
    const ctx = p.stateContext;
    const ctxBits: string[] = [];
    if (ctx.dominantSector) ctxBits.push(`sector=${ctx.dominantSector}`);
    if (ctx.inflationYoyPct !== undefined) ctxBits.push(`cpi=${ctx.inflationYoyPct}%`);
    if (ctx.foodInflationYoyPct !== undefined) ctxBits.push(`foodCpi=${ctx.foodInflationYoyPct}%`);
    if (ctx.upperSecondaryCompletionPct !== undefined) ctxBits.push(`secEd=${ctx.upperSecondaryCompletionPct}%`);
    if (ctx.hospitalBedsPer10k !== undefined) ctxBits.push(`beds=${ctx.hospitalBedsPer10k}/10k`);
    if (ctx.healthcareStaffPer10k !== undefined) ctxBits.push(`staff=${ctx.healthcareStaffPer10k}/10k`);
    if (ctxBits.length > 0) parts.push(`stateCtx(${ctxBits.join(', ')})`);
  }
  parts.push(`deterministic=${describeDeterministicOutcome(journey)}`);
  return `- ${parts.join(' | ')}`;
}

/** Builds the batch prompt: all policy clauses plus compact summaries of the batch citizens. */
function buildPrompt(model: PolicyModel, batch: SimulatedCase[]): string {
  const clauses = model.clauses.map((clause) => `Clause ${clause.id}: ${clause.text}`).join('\n\n');
  const citizens = batch.map(describeCase).join('\n');
  return [
    `Policy clauses:\n${clauses}`,
    `Citizens in this batch (${batch.length}):\n${citizens}`,
    `Simulate all ${batch.length} citizens above and call the tool.`,
  ].join('\n\n');
}

/** What the simulation said about one citizen, kept only where it can be trusted: a clause id the policy has, trimmed text. */
interface SimReading { clauseId?: ClauseId; practicalBarriers: string[]; reasoning?: string }

/** Reads the parts of one AI answer the merge may use, dropping a clause id the policy doesn't have. */
function readSimulation(sim: SimulatedCitizen, knownClauseIds: ReadonlySet<ClauseId>): SimReading {
  const practicalBarriers = sim.practicalBarriers.map((barrier) => barrier.trim()).filter(Boolean).slice(0, 4);
  const reasoning = sim.reasoning?.trim() || undefined;
  const clauseId = sim.clauseId && knownClauseIds.has(sim.clauseId) ? sim.clauseId : undefined;
  return { practicalBarriers, ...(clauseId ? { clauseId } : {}), ...(reasoning ? { reasoning } : {}) };
}

/** Picks the flag an answer earns: a barrier needs a clause and a barrier, an unclear clause a clause and a reason. */
function flagOf(assessment: SimulatedCitizen['assessment'], read: SimReading): SimulationNote['flag'] {
  if (assessment === 'procedural_barrier' && read.clauseId && read.practicalBarriers.length > 0) return 'procedural_barrier';
  if (assessment === 'unclear_clause' && read.clauseId && read.reasoning) return 'unclear_clause';
  return 'none';
}

/** Says whether a journey passed every check the app can make: route_open, or Unclear only because it assumed who
 * is covered (the facts behind that are a data limit, and every later stage passed). */
function passedEveryCheck(journey: Journey): boolean {
  if (journey.outcome === 'route_open') return true;
  return journey.outcome === 'unknown' && journey.unknownCause?.kind === 'not_checkable' && journey.assumed !== undefined;
}

/** Says whether a barrier is on the clause whose coverage the journey only assumed. There the AI usually names why the
 * person is not covered at all ("no personal diesel vehicle"), not something that stops a claim, so it never blocks. */
function onAssumedClause(journey: Journey, clauseId: ClauseId): boolean {
  return journey.assumed?.clauseId === clauseId;
}

/** Ends a journey that passed every check as blocked by the practical barrier the simulation found at one clause. */
function blockByBarrier(journey: Journey, clauseId: ClauseId, read: SimReading): Journey {
  const ruleId = `sim:procedural:${clauseId}`;
  const detail = read.reasoning ?? read.practicalBarriers.join('; ');
  const step: JourneyStep = { label: `Practical barrier (Clause ${clauseId})`, clauseId, ruleId, result: 'fail', detail };
  const { routeVia: _droppedRoute, unknownCause: _droppedCause, ...rest } = journey;
  return {
    ...rest,
    outcome: 'blocked',
    blockedBy: { ruleId, clauseId, requirement: 'procedural_barrier' },
    steps: [...journey.steps, step],
    simulation: { practicalBarriers: read.practicalBarriers, clauseIds: [clauseId], flag: 'procedural_barrier' },
  };
}

/** Turns an open route unknown because the simulation found one clause unclear in practice for this citizen. */
function unclearInPractice(journey: Journey, clauseId: ClauseId, reasoning: string, read: SimReading): Journey {
  const ruleId = `sim:unclear:${clauseId}`;
  const step: JourneyStep = { label: `Clause ${clauseId} unclear in practice`, clauseId, ruleId, result: 'unknown', detail: reasoning };
  const { routeVia: _droppedRoute, ...rest } = journey;
  return {
    ...rest,
    outcome: 'unknown',
    unknownCause: { kind: 'policy_unclear', ruleId, clauseId },
    steps: [...journey.steps, step],
    simulation: { practicalBarriers: read.practicalBarriers, unclearClauseNote: reasoning, clauseIds: [clauseId], flag: 'unclear_clause' },
  };
}

/** Builds the note attached to a journey whose outcome the simulation leaves as the rules decided. */
function noteOf(flag: SimulationNote['flag'], read: SimReading): SimulationNote {
  return {
    practicalBarriers: read.practicalBarriers,
    ...(flag === 'unclear_clause' && read.reasoning ? { unclearClauseNote: read.reasoning } : {}),
    clauseIds: read.clauseId ? [read.clauseId] : [],
    flag,
  };
}

/** Merges one AI simulation result onto the deterministic citizen + journey while preserving all hard rules. A
 * practical barrier blocks only a journey that passed every check; an unclear clause changes only an open route.
 * Deterministic excluded, blocked and unknown outcomes are never overridden: they only get the note. */
export function mergeSimulation(base: SimulatedCase, sim: SimulatedCitizen, knownClauseIds: ReadonlySet<ClauseId>): SimulatedCase {
  const { citizen, journey } = base;
  const updatedCitizen: Citizen = { ...citizen, name: sim.name.trim() || citizen.name, story: sim.story.trim() || citizen.story };
  const read = readSimulation(sim, knownClauseIds);
  const flag = flagOf(sim.assessment, read);
  if (flag === 'procedural_barrier' && read.clauseId && passedEveryCheck(journey) && !onAssumedClause(journey, read.clauseId)) {
    return { citizen: updatedCitizen, journey: blockByBarrier(journey, read.clauseId, read) };
  }
  if (flag === 'unclear_clause' && read.clauseId && read.reasoning && journey.outcome === 'route_open') {
    return { citizen: updatedCitizen, journey: unclearInPractice(journey, read.clauseId, read.reasoning, read) };
  }
  return { citizen: updatedCitizen, journey: { ...journey, simulation: noteOf(flag, read) } };
}

/** Splits indexed cases into fixed-size batches. */
function chunkCases(cases: SimulatedCase[], size: number): IndexedCase[][] {
  const batches: IndexedCase[][] = [];
  for (let i = 0; i < cases.length; i += size) {
    batches.push(cases.slice(i, i + size).map((item, offset) => ({ index: i + offset, item })));
  }
  return batches;
}

/**
 * Simulates a batch of deterministically evaluated citizens using Amazon Nova 2 Lite (`sim` tier).
 * Processes batches of 10 with bounded concurrency (<= 3), recursively splits on `max_tokens`, and
 * gracefully falls back to deterministic outcomes on any failure without ever throwing.
 */
export async function simulateCitizens(input: SimulateBatchInput): Promise<SimulateBatchOutput> {
  const total = input.cases.length;
  if (total === 0) return { cases: [], calls: [], simulatedCount: 0, fallbackCount: 0 };

  const knownClauseIds = new Set<ClauseId>(input.model.clauses.map((clause) => clause.id));
  const outputCases: SimulatedCase[] = input.cases.map((item) => ({ ...item }));
  const calls: AiCall[] = [];
  let simulatedCount = 0;
  let fallbackCount = 0;
  let completed = 0;

  const markFallback = (slice: IndexedCase[]): void => {
    fallbackCount += slice.length;
    completed += slice.length;
    input.onProgress?.(completed, total);
  };

  const processSlice = async (slice: IndexedCase[]): Promise<void> => {
    if (slice.length === 0) return;
    if (input.beforeCall?.()) {
      markFallback(slice);
      return;
    }

    let result: Awaited<ReturnType<typeof callForJson<z.infer<typeof BatchSimulationSchema>>>>;
    try {
      result = await callForJson({
        purpose: 'citizen simulation',
        tier: 'sim',
        system: CITIZEN_SIMULATOR_SYSTEM,
        prompt: buildPrompt(input.model, slice.map((entry) => entry.item)),
        schema: BatchSimulationSchema,
        toolName: 'simulate_citizens',
        maxTokens: SIM_MAX_TOKENS,
        onSpend: input.onSpend,
      });
    } catch {
      markFallback(slice);
      return;
    }

    if (!result.ok) {
      if (result.kind === 'max_tokens' && slice.length > 1) {
        const mid = Math.floor(slice.length / 2);
        await processSlice(slice.slice(0, mid));
        await processSlice(slice.slice(mid));
        return;
      }
      markFallback(slice);
      return;
    }

    calls.push(result.data.call);
    const byId = new Map<string, SimulatedCitizen>();
    for (const entry of result.data.data.citizens) {
      if (!byId.has(entry.citizenId)) byId.set(entry.citizenId, entry);
    }

    for (const { index, item } of slice) {
      const sim = byId.get(item.citizen.id);
      if (sim) {
        outputCases[index] = mergeSimulation(item, sim, knownClauseIds);
        simulatedCount += 1;
      } else {
        fallbackCount += 1;
      }
    }
    completed += slice.length;
    input.onProgress?.(completed, total);
  };

  const batches = chunkCases(input.cases, BATCH_SIZE);
  let nextBatch = 0;
  const workerCount = Math.min(SIM_CONCURRENCY, batches.length);
  const worker = async (): Promise<void> => {
    while (nextBatch < batches.length) {
      const batch = batches[nextBatch++];
      if (batch) await processSlice(batch);
    }
  };

  await Promise.all(Array.from({ length: workerCount }, worker));
  return { cases: outputCases, calls, simulatedCount, fallbackCount };
}
