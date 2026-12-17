import { readableJourneyStep, splitEligibility, type Journey, type JourneyStep as EngineStep, type PolicyModel } from '@civic/core';
import type { JourneyStep, JourneyStepResult } from '../types';

// A citizen's walk through one policy version as Policy World plays it: each step the rules engine took, in order,
// with the clause and the engine's own plain sentence, and the amount of aid the policy states for the category they
// qualify under. Read straight from runJourney's result and the clause text; no AI call.

const RESULTS: Record<EngineStep['result'], JourneyStepResult> = { pass: 'pass', fail: 'blocked', unknown: 'unclear', info: 'info' };

/** Words before an amount that say it is the aid paid, not an income limit, as in "amount RM1,100" or "receives RM300". */
const AMOUNT = /\b(?:amount(?:\s+of)?|receives?|paid|payment\s+of|entitled\s+to|grant\s+of)\s*:?\s*RM\s?(\d[\d,]*(?:\.\d+)?)/i;

/**
 * The engine's steps with the coverage categories it tried as alternatives settled into one: categories are tried until
 * one passes, so a failed category before a passing or unclear one did not stop the citizen and is dropped. When every
 * category failed, only the first failure is kept. A walk that ends at the first blocked step then ends truly.
 */
function settledSteps(model: PolicyModel, journey: Journey): EngineStep[] {
  const categories = new Set(splitEligibility(model.rules).categories.map((rule) => rule.id));
  const isCategory = (step: EngineStep) => step.ruleId !== undefined && categories.has(step.ruleId);
  const tried = journey.steps.filter(isCategory);
  const settled = tried.some((step) => step.result !== 'fail');
  const firstFail = tried.find((step) => step.result === 'fail');
  return journey.steps.filter((step) => !isCategory(step) || step.result !== 'fail' || (!settled && step === firstFail));
}

/** Turns the engine's steps into world steps, in order, with alternative coverage categories settled into one. */
export function journeySteps(model: PolicyModel, journey: Journey): JourneyStep[] {
  return settledSteps(model, journey).map((step) => {
    const readable = readableJourneyStep(step);
    const stop: JourneyStep = { label: readable.label, clauseRef: step.clauseId ?? null, result: RESULTS[step.result], text: readable.detail };
    const unknown = journey.unknownCause;
    if (journey.assumed && step.ruleId === journey.assumed.ruleId) stop.check = 'assumed';
    if (unknown?.kind === 'not_checkable' && (unknown.ruleId ? unknown.ruleId === step.ruleId
      : step.result === 'unknown' && (!unknown.clauseId || unknown.clauseId === step.clauseId))) {
      stop.check = 'not_checkable';
    }
    return stop;
  });
}

/** Reads the aid amount a clause states, as in "amount RM1,100"; null when it states none. */
export function amountInClause(text: string): number | null {
  const match = AMOUNT.exec(text);
  if (!match?.[1]) return null;
  const amount = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

/** Every amount the policy's coverage clauses state. */
function statedAmounts(model: PolicyModel): number[] {
  const clauseIds = new Set(model.rules.filter((rule) => rule.kind === 'eligibility').map((rule) => rule.clauseId));
  return model.clauses.filter((clause) => clauseIds.has(clause.id))
    .map((clause) => amountInClause(clause.text)).filter((amount): amount is number => amount !== null);
}

/**
 * The aid a citizen receives in one version, in RM: the amount stated in the clause of the coverage rule they passed,
 * 0 when they cannot claim, and null when the policy states no amount at all.
 */
export function benefitOf(model: PolicyModel, journey: Journey): number | null {
  const stated = statedAmounts(model);
  if (stated.length === 0) return null;
  if (journey.outcome !== 'route_open') return 0;
  const eligibility = new Map(model.rules.filter((rule) => rule.kind === 'eligibility').map((rule) => [rule.id, rule.clauseId]));
  const passed = journey.steps.find((step) => step.result === 'pass' && step.ruleId !== undefined && eligibility.has(step.ruleId));
  const clauseId = passed?.ruleId === undefined ? undefined : eligibility.get(passed.ruleId);
  const clause = model.clauses.find((candidate) => candidate.id === clauseId);
  const amount = clause ? amountInClause(clause.text) : null;
  return amount ?? (stated.length === 1 ? stated[0]! : null);
}
