import type { Change, PolicyVersion } from '../types';

// How a citizen looks under the policy version on show. Under the original policy everyone is neutral; switching to
// the amended policy lights up the people it newly helps (green glow and a small jump) and marks the people it newly
// blocks (a red marker). Everyone else stays as they were.

export type NpcVisual = 'neutral' | 'celebrate' | 'distress';

/** Picks a citizen's look from how the amendment changed them and which version is on show. */
export function npcVisual(change: Change, version: PolicyVersion): NpcVisual {
  if (version === 'original') return 'neutral';
  if (change === 'newly_helped') return 'celebrate';
  if (change === 'newly_blocked') return 'distress';
  return 'neutral';
}
