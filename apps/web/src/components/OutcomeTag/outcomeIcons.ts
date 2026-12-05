import type { Outcome } from '@civic/core';
import { BlockedSign, CanClaimSign, NotCoveredSign, UnknownSign, type Sign } from './OutcomeSigns';

// The sign of each outcome, shared by every component that shows one: a solid circle with a tick, a stop-sign
// octagon with a cross, a square with a dash and a dashed circle with a question mark. Each outcome has its own
// shape, so it reads without colour.

export const outcomeIcons: Record<Outcome, Sign> = {
  route_open: CanClaimSign,
  blocked: BlockedSign,
  excluded: NotCoveredSign,
  unknown: UnknownSign,
};
