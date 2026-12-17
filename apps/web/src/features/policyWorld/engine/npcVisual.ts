import type { Change, Outcome, PolicyVersion } from '../types';

// How a citizen looks under the policy version on show. Every resident wears a ground and overhead outcome halo
// reflecting their live outcome under BOTH original and amended versions (can-green, unknown-amber, blocked-red,
// not-covered slate), so flipping T visibly shifts the plaza's color field. Switching to the amended policy also
// lights up newly helped people (celebrate bounce + sparkles) and marks newly blocked people (distress diamond).

export type NpcVisual = 'neutral' | 'celebrate' | 'distress';

/** Picks a citizen's look from how the amendment changed them and which version is on show. */
export function npcVisual(change: Change, version: PolicyVersion): NpcVisual {
  if (version === 'original') return 'neutral';
  if (change === 'newly_helped') return 'celebrate';
  if (change === 'newly_blocked') return 'distress';
  return 'neutral';
}

export interface ResidentVisualState {
  reaction: NpcVisual;
  /** Outcome halo tone shown on every resident under BOTH original and amended versions. */
  halo: Outcome;
  /** Gentle ring pulse for residents whose outcome changes across versions. */
  pulsing: boolean;
  /** Celebratory sparkles + bounce when newly helped under the amended version. */
  sparkles: boolean;
  /** Overhead warning diamond when newly blocked under the amended version. */
  alert: boolean;
}

/** Full visual state for a resident under the active policy version (halos always reflect current outcome). */
export function residentVisual(
  outcome: Record<PolicyVersion, Outcome>,
  change: Change,
  version: PolicyVersion,
): ResidentVisualState {
  const reaction = npcVisual(change, version);
  const currentOutcome = outcome[version];
  const changed = outcome.original !== outcome.amended;
  return {
    reaction,
    halo: currentOutcome,
    pulsing: reaction !== 'neutral' || (changed && version === 'original'),
    sparkles: reaction === 'celebrate',
    alert: reaction === 'distress',
  };
}
