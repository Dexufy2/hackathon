import type { PercentileBin, StateData } from '../types/dataPack.js';

// Estimates how many households fall under an income limit from DOSM percentile bins. Each bin is one
// percentage point of households. A bin whose max passes the limit counts fully; a bin whose min fails
// it is left out; a bin that straddles the limit adds to the upper bound only. The top bin has no max
// (null), so it can only straddle or be left out.

export interface ShareRange { lowerPct: number; upperPct: number }
export interface HouseholdRange { lower: number; upper: number }

type LimitOp = '<' | '<=';

const PASSES: Record<LimitOp, (value: number, limit: number) => boolean> = {
  '<': (value, limit) => value < limit,
  '<=': (value, limit) => value <= limit,
};

/** Places one bin against the limit: wholly under it, straddling it, or out. */
function placeBin(bin: PercentileBin, limit: number, op: LimitOp): 'full' | 'straddle' | 'out' {
  const passes = PASSES[op];
  if (bin.max !== null && passes(bin.max, limit)) return 'full';
  return passes(bin.min, limit) ? 'straddle' : 'out';
}

/** Estimates the share of households under a limit as a range of percentage points. */
export function estimateShareBelow(bins: PercentileBin[], limit: number, op: LimitOp): ShareRange {
  const places = bins.map(bin => placeBin(bin, limit, op));
  const full = places.filter(place => place === 'full').length;
  const straddle = places.filter(place => place === 'straddle').length;
  return { lowerPct: full, upperPct: full + straddle };
}

/** Turns a share into household counts for a state or the nation, or null when there is no household figure. */
export function estimateHouseholds(area: Pick<StateData, 'households'>, share: ShareRange): HouseholdRange | null {
  if (!area.households) return null;
  const { count } = area.households;
  return { lower: Math.round((count * share.lowerPct) / 100), upper: Math.round((count * share.upperPct) / 100) };
}
