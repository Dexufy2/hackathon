import type { Journey, Outcome } from '../types/journey.js';
import type { ChangeIntent, RetestResult, Transition, TransitionKind } from '../types/retest.js';
import { issueKeyOf } from './issueGrouping.js';

// Compares two policy versions: how each citizen's outcome moved, and what the change broke or fixed.

export interface CompareInput { before: Journey[]; after: Journey[]; intents: ChangeIntent[] }

const KINDS: TransitionKind[] = ['fixed', 'still_broken', 'side_effect', 'intended_change', 'still_works', 'unchanged_other'];

/** Classifies how one citizen's outcome moved from one version to the next. */
function classify(before: Outcome, after: Outcome, intents: ChangeIntent[]): TransitionKind {
  if (before === 'blocked') return after === 'route_open' ? 'fixed' : after === 'blocked' ? 'still_broken' : 'unchanged_other';
  if (before !== 'route_open') return 'unchanged_other';
  if (after === 'route_open') return 'still_works';
  if (after === 'excluded' && intents.includes('change_eligibility')) return 'intended_change';
  return after === 'blocked' || after === 'excluded' ? 'side_effect' : 'unchanged_other';
}

/** Returns the issue key of a blocked journey, or undefined for any other outcome. */
function blockedKey(journey: Journey): string | undefined {
  return journey.outcome === 'blocked' ? issueKeyOf(journey) : undefined;
}

/** Builds the transition for one citizen present in both versions. */
function buildTransition(before: Journey, after: Journey, intents: ChangeIntent[]): Transition {
  const issueKeyBefore = blockedKey(before);
  const issueKeyAfter = blockedKey(after);
  return {
    citizenId: before.citizenId, before: before.outcome, after: after.outcome,
    kind: classify(before.outcome, after.outcome, intents),
    ...(issueKeyBefore ? { issueKeyBefore } : {}),
    ...(issueKeyAfter ? { issueKeyAfter } : {}),
  };
}

/** Counts the transitions of each kind, with a zero for every kind. */
function countKinds(transitions: Transition[]): Record<TransitionKind, number> {
  const counts = Object.fromEntries(KINDS.map(kind => [kind, 0])) as Record<TransitionKind, number>;
  for (const transition of transitions) counts[transition.kind] += 1;
  return counts;
}

/** Lists blocked keys in the after journeys that no before journey was blocked by. */
function findNewKeys(before: Journey[], after: Journey[]): string[] {
  const seen = new Set(before.map(blockedKey));
  const keys = after.map(blockedKey).filter((key): key is string => key !== undefined && !seen.has(key));
  return [...new Set(keys)];
}

/** Compares two versions' journeys, pairing citizens present in both. */
export function compareVersions(input: CompareInput): RetestResult {
  const { before, after, intents } = input;
  const afterById = new Map(after.map(journey => [journey.citizenId, journey]));
  const transitions = before.flatMap(journey => {
    const match = afterById.get(journey.citizenId);
    return match ? [buildTransition(journey, match, intents)] : [];
  });
  return {
    fromVersion: before[0]?.version ?? 0, toVersion: after[0]?.version ?? 0,
    transitions, newIssueKeys: findNewKeys(before, after), counts: countKinds(transitions),
  };
}
