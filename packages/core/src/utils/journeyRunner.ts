import type { Citizen } from '../types/citizen.js';
import type { Journey, JourneyStep } from '../types/journey.js';
import type { Channel, PolicyModel, PolicyRule } from '../types/policy.js';
import { assumedStep, coverageStep, deadlineStep, listStep, routeStep } from './journeyDetails.js';
import type { CategoryCheck, RuleOfKind, RuleVerdict, UnknownCause } from './rulesEngine.js';
import {
  checkCategory, checkDeadline, checkGap, checkRecipientList, evaluateEligibility, factGap, findRoute, isUncheckable, rulesOfKind,
  splitEligibility,
} from './rulesEngine.js';

// runJourney walks one citizen through one policy version and is the only thing in the product
// that decides an outcome. Order: who is covered, recipient list, each step by order, deadlines.
// The first check that doesn't pass ends the journey, with one exception: when only facts the app
// can't check leave who is covered open, the journey assumes the citizen qualifies and tests the rest.

type JourneyEnd = Pick<Journey, 'outcome' | 'blockedBy' | 'unknownCause'>;
type Assumption = NonNullable<Journey['assumed']>;
interface Stage { steps: JourneyStep[]; end?: JourneyEnd; via?: Channel; assumed?: Assumption }
interface RuleCheck { step: JourneyStep; verdict: RuleVerdict; onFail: JourneyEnd }

/** Ends a journey as blocked by one rule's requirement. */
function blockedBy(rule: PolicyRule, requirement: string): JourneyEnd {
  return { outcome: 'blocked', blockedBy: { ruleId: rule.id, clauseId: rule.clauseId, requirement } };
}

/** Ends a journey as unknown, keeping the cause the rules engine gave. */
function unknownEnd(verdict: RuleVerdict): JourneyEnd {
  return verdict.unknownCause ? { outcome: 'unknown', unknownCause: verdict.unknownCause } : { outcome: 'unknown' };
}

/** Checks rules one by one and stops at the first that doesn't pass; keeps the first route used. */
function checkInOrder<R>(rules: R[], checkOne: (rule: R) => RuleCheck): Stage {
  const steps: JourneyStep[] = [];
  let via: Channel | undefined;
  for (const rule of rules) {
    const { step, verdict, onFail } = checkOne(rule);
    steps.push(step);
    via ??= verdict.via;
    if (verdict.result === 'fail') return { steps, end: onFail };
    if (verdict.result === 'unknown') return { steps, end: unknownEnd(verdict) };
  }
  return via ? { steps, via } : { steps };
}

/** Checks the rules everyone must meet until one fails, then the categories until one passes, keeping each check for its step. */
function checkCategories(rules: PolicyRule[], citizen: Citizen): { rule: RuleOfKind<'eligibility'>; check: CategoryCheck }[] {
  const checked: { rule: RuleOfKind<'eligibility'>; check: CategoryCheck }[] = [];
  const { required, categories } = splitEligibility(rules);
  for (const rule of required) {
    const check = checkCategory(rule, citizen);
    checked.push({ rule, check });
    if (check.result === 'fail') return checked;
  }
  for (const rule of categories) {
    const check = checkCategory(rule, citizen);
    checked.push({ rule, check });
    if (check.result === 'pass') break;
  }
  return checked;
}

/** Names what a journey may assume when only facts the app can't check leave who is covered open; nothing for any other cause. */
function assumptionOf(cause: UnknownCause | undefined): Assumption | undefined {
  if (cause?.kind !== 'not_checkable' || !cause.ruleId || !cause.clauseId || !cause.unchecked) return undefined;
  return { ruleId: cause.ruleId, clauseId: cause.clauseId, unchecked: cause.unchecked };
}

/** Stage 1: who is covered. No passing category means excluded, unless a missing or uncheckable fact leaves it open.
 * When only uncheckable facts leave it open, the stage also says what it assumed, so the later stages still run. */
function checkCoverage(rules: PolicyRule[], citizen: Citizen): Stage {
  const checked = checkCategories(rules, citizen);
  const steps = checked.map(({ rule, check }) => coverageStep(rule, check));
  const verdict = evaluateEligibility(rules, citizen);
  if (verdict.result === 'pass') return { steps };
  if (verdict.result === 'fail') return { steps, end: { outcome: 'excluded' } };
  const gap = checked.find(({ check }) => check.unknownFact !== undefined);
  const unchecked = checked.filter(({ rule, check }) => check.result === 'unknown' && isUncheckable(rule)).map(({ rule }) => rule);
  const unknownCause = gap?.check.unknownFact ? factGap(gap.rule, gap.check.unknownFact) : checkGap(unchecked);
  const end = unknownEnd({ result: 'unknown', unknownCause });
  const assumed = assumptionOf(unknownCause);
  return assumed ? { steps: [...steps, assumedStep(assumed)], end, assumed } : { steps, end };
}

/** Stage 2: the recipient list. Off the list with no appeal means blocked. */
function checkLists(rules: PolicyRule[], citizen: Citizen): Stage {
  return checkInOrder(rulesOfKind(rules, 'list_required'), rule => {
    const verdict = checkRecipientList(rule, citizen);
    return { step: listStep(rule, verdict, citizen), verdict, onFail: blockedBy(rule, 'on_recipient_list') };
  });
}

/** Stage 3: each step by order. No usable channel means blocked. */
function checkSteps(rules: PolicyRule[], citizen: Citizen): Stage {
  const steps = rulesOfKind(rules, 'step').sort((a, b) => a.order - b.order);
  return checkInOrder(steps, rule => {
    const verdict = findRoute(rule, citizen);
    return { step: routeStep(rule, verdict), verdict, onFail: blockedBy(rule, `step:${rule.stepName}:channel`) };
  });
}

/** Stage 4: deadlines. Acting late where late claims are excluded means excluded. */
function checkDeadlines(rules: PolicyRule[], citizen: Citizen): Stage {
  return checkInOrder(rulesOfKind(rules, 'deadline'), rule => {
    const verdict = checkDeadline(rule, citizen);
    return { step: deadlineStep(rule, verdict), verdict, onFail: { outcome: 'excluded' } };
  });
}

const LATER_STAGES = [checkLists, checkSteps, checkDeadlines];

/** Runs the stages after who is covered, in order, until one doesn't pass; keeps the first route used. */
function checkLaterStages(rules: PolicyRule[], citizen: Citizen): Stage {
  const steps: JourneyStep[] = [];
  let via: Channel | undefined;
  for (const stage of LATER_STAGES) {
    const result = stage(rules, citizen);
    steps.push(...result.steps);
    via ??= result.via;
    if (result.end) return { steps, end: result.end };
  }
  return via ? { steps, via } : { steps };
}

/** Walks one citizen through one policy version and decides the outcome. A journey that assumed who is covered keeps
 * that assumption and is never route_open: it ends where a later stage ends, or stays unknown for the data limit. */
export function runJourney(model: PolicyModel, version: number, citizen: Citizen): Journey {
  const start = { citizenId: citizen.id, version };
  const coverage = checkCoverage(model.rules, citizen);
  if (coverage.end && !coverage.assumed) return { ...start, steps: coverage.steps, ...coverage.end };
  const later = checkLaterStages(model.rules, citizen);
  const steps = [...coverage.steps, ...later.steps];
  if (coverage.end && coverage.assumed) return { ...start, steps, ...(later.end ?? coverage.end), assumed: coverage.assumed };
  if (later.end) return { ...start, steps, ...later.end };
  const open: Journey = { ...start, outcome: 'route_open', steps };
  return later.via ? { ...open, routeVia: later.via } : open;
}
