import type { PolicyVersion, WorldData } from '../types';
import { claimsOnAppeal, sureAidRm } from './journey';

// The live counter's numbers. Helped comes from the whole tested population (totals), so it matches the Results and
// Report steps; newly blocked counts the citizens the amendment hurts, all of whom the data lane keeps in the town.

export interface ImpactCounts {
  helpedOriginal: number;
  helpedAmended: number;
  newlyBlocked: number;
  testedOriginal?: number;
  testedAmended?: number;
  newlyHelpedAidRm?: number | null;
  /** Of those who can claim under the amendment, how many in town can do so only if an appeal succeeds. */
  onAppealAmended?: number;
}

/** Counts who can claim under each version and who the amendment newly blocks. */
export function impactCounts(world: WorldData): ImpactCounts & {
  testedOriginal: number; testedAmended: number; newlyHelpedAidRm: number | null; onAppealAmended: number;
} {
  const tested = (version: PolicyVersion) => Object.values(world.totals[version]).reduce((sum, count) => sum + count, 0);
  const newlyHelped = world.hasAmendment
    ? world.citizens.filter((citizen) => citizen.change === 'newly_helped'
      && citizen.outcome.original !== 'eligible' && citizen.outcome.amended === 'eligible')
    : [];
  // Only aid a citizen surely gets counts: a claim that rests on an appeal has no sure amount, and is counted apart.
  const onAppeal = newlyHelped.filter((citizen) => claimsOnAppeal(citizen, 'amended'));
  const amounts = newlyHelped.filter((citizen) => !onAppeal.includes(citizen)).map((citizen) => sureAidRm(citizen, 'amended'));
  const newlyHelpedAidRm = amounts.length && amounts.every((amount) => amount !== null)
    ? amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0)
    : null;
  const version: PolicyVersion = world.hasAmendment ? 'amended' : 'original';
  const onAppealAmended = world.citizens.filter((citizen) => claimsOnAppeal(citizen, version)).length;
  return {
    testedOriginal: tested('original'),
    testedAmended: tested('amended'),
    newlyHelpedAidRm,
    onAppealAmended,
    helpedOriginal: world.totals.original.eligible,
    helpedAmended: world.totals.amended.eligible,
    newlyBlocked: world.hasAmendment ? world.citizens.filter((citizen) => citizen.change === 'newly_blocked').length : 0,
  };
}
