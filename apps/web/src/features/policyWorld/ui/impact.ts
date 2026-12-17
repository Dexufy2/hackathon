import type { WorldData } from '../types';

// The live counter's numbers. Helped comes from the whole tested population (totals), so it matches the Results and
// Report steps; newly blocked counts the citizens the amendment hurts, all of whom the data lane keeps in the town.

export interface ImpactCounts {
  helpedOriginal: number;
  helpedAmended: number;
  newlyBlocked: number;
}

/** Counts who can claim under each version and who the amendment newly blocks. */
export function impactCounts(world: WorldData): ImpactCounts {
  return {
    helpedOriginal: world.totals.original.eligible,
    helpedAmended: world.totals.amended.eligible,
    newlyBlocked: world.hasAmendment ? world.citizens.filter((citizen) => citizen.change === 'newly_blocked').length : 0,
  };
}
