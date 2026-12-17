import type { ImpactDelta, PopulationImpact } from '@civic/core';
import { assumedCoverageWords as w } from '@constants/copy';

// The one place that words a household estimate whose coverage rests on facts the app can't check. Such households
// are assumed to qualify only to test their later steps: never counted as Can claim, and their Blocked figure is an
// upper bound, since the households that really qualify can only be fewer. With no assumption every answer here is
// "nothing to add", so each screen reads exactly as before.

/** Lists facts mid-sentence, the first three then a count, as in "vehicle ownership, occupation, age and 2 more". */
export function factList(facts: string[]): string {
  const named = facts.slice(0, 3).map(lowerFirstWord);
  const more = facts.length - named.length;
  return more > 0 ? `${named.join(', ')} and ${Math.round(more).toLocaleString('en-GB')} more` : named.join(', ');
}

/** Lower-cases the first letter of an ordinary word ("Vehicle ownership"), leaving names such as "BUDI" or "MyKad". */
function lowerFirstWord(text: string): string {
  return /^[A-Z][a-z]*(?=[\s,-]|$)/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/** Says whether the Blocked figure counts households only assumed to qualify, so it is an upper bound. */
export function isUpperBound(impact: PopulationImpact): boolean {
  return Math.round(impact.assumedCoverage?.blockedHouseholds ?? 0) > 0;
}

/** Says whether Can claim can't be estimated: households were assumed to qualify and none is counted as Can claim. */
export function canClaimUnknown(impact: PopulationImpact): boolean {
  return impact.assumedCoverage !== undefined && Math.round(impact.overall.eligible.households) === 0;
}

/** The sentence on households facing barriers when some or all were only assumed to qualify; undefined otherwise. */
export function assumedBarriersSentence(impact: PopulationImpact): string | undefined {
  if (!isUpperBound(impact)) return undefined;
  const { households, pct } = impact.overall.blocked;
  const assumed = impact.assumedCoverage?.blockedHouseholds ?? 0;
  // Compared as shown, so a weighted remainder never reads "150, including up to 150".
  if (Math.round(assumed) >= Math.round(households)) return w.barriersAll(households, pct);
  return w.barriersSome(households, pct, assumed);
}

/** Why households were assumed to qualify, naming the facts the app can't check; undefined when none was. */
export function assumedReason(impact: PopulationImpact): string | undefined {
  if (!impact.assumedCoverage) return undefined;
  return w.reason(factList(impact.assumedCoverage.unchecked));
}

/** One version's Can claim count in a Before/After comparison; a minimum when that version assumed who qualifies. */
export interface VersionCanClaim {
  version: number;
  households: number;
  pct: number;
  minimum: boolean;
}

/** One version's Can claim from its own estimate: a minimum when that estimate assumed who qualifies. */
export function canClaimOf(impact: PopulationImpact, version: number): VersionCanClaim {
  const { households, pct } = impact.overall.eligible;
  return { version, households, pct, minimum: impact.assumedCoverage !== undefined };
}

/**
 * Works out Can claim on both sides of a change when only the after-side estimate is at hand (before = after − change).
 * The delta says only that some side assumed who qualifies, not which, so the before side is marked "at least" whenever
 * it might be a minimum. A caller holding both estimates uses canClaimOf on each instead, for exact labels.
 */
export function canClaimSides(after: PopulationImpact, delta: ImpactDelta): { before: VersionCanClaim; after: VersionCanClaim } {
  const afterSide = canClaimOf(after, delta.toVersion);
  return {
    before: {
      version: delta.fromVersion,
      households: afterSide.households - delta.eligibleHouseholdsDelta,
      pct: Math.max(0, afterSide.pct - delta.eligiblePctDelta),
      minimum: delta.assumedCoverage === true,
    },
    after: afterSide,
  };
}

/** Says whether both sides have households that surely can claim, so both can be shown. With none on either side, a
 * comparison means nothing: Can claim can't be compared. */
export function hasCanClaimSides(before: VersionCanClaim, after: VersionCanClaim): boolean {
  return Math.round(before.households) > 0 && Math.round(after.households) > 0;
}

/** The Can claim value of a change where some side assumed who qualifies: the two counts as they are, each minimum
 * marked "at least" and no computed change (a minimum's drop is mostly the method), or "can't be compared". */
export function assumedCanClaimChange(before: VersionCanClaim, after: VersionCanClaim): string {
  return hasCanClaimSides(before, after) ? w.changeCanClaimSides(before, after) : w.changeCanClaim;
}

/** The note on which versions' Can claim figures are minimums; undefined when the two can't be compared or neither is. */
export function canClaimMinimumNote(before: VersionCanClaim, after: VersionCanClaim): string | undefined {
  const versions = [before, after].filter((side) => side.minimum).map((side) => side.version);
  return hasCanClaimSides(before, after) && versions.length > 0 ? w.changeMinimumNote(versions) : undefined;
}

/** The note under a table of group or state figures, for whichever of its columns rest on the assumption. */
export function assumedTableNote(impact: PopulationImpact): string | undefined {
  const notes = [canClaimUnknown(impact) ? w.tableCanClaim : '', isUpperBound(impact) ? w.tableBlocked : ''].filter(Boolean);
  return notes.length > 0 ? notes.join(' ') : undefined;
}
