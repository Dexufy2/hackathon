import type { PopulationImpact } from '@civic/core';
import { assumedCoverageWords, type AssumedCoverageWords } from '@constants/copy';

// The one place that words a household estimate whose coverage rests on facts the app can't check. Such households
// are assumed to qualify only to test their later steps: never counted as Can claim, and their Blocked figure is an
// upper bound, since the households that really qualify can only be fewer. With no assumption every answer here is
// "nothing to add", so each screen reads exactly as before. Each wording function takes the words to use, English unless
// the Bahasa Malaysia report passes its own; the figures are the same either way.

/** Lists facts mid-sentence, the first three then a count, as in "vehicle ownership, occupation, age and 2 more". */
export function factList(facts: string[], w: AssumedCoverageWords = assumedCoverageWords): string {
  const named = facts.slice(0, 3).map(lowerFirstWord);
  const more = facts.length - named.length;
  return more > 0 ? w.andMore(named.join(', '), more) : named.join(', ');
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
export function assumedBarriersSentence(impact: PopulationImpact, w: AssumedCoverageWords = assumedCoverageWords): string | undefined {
  if (!isUpperBound(impact)) return undefined;
  const { households, pct } = impact.overall.blocked;
  const assumed = impact.assumedCoverage?.blockedHouseholds ?? 0;
  // Compared as shown, so a weighted remainder never reads "150, including up to 150".
  if (Math.round(assumed) >= Math.round(households)) return w.barriersAll(households, pct);
  return w.barriersSome(households, pct, assumed);
}

/** Why households were assumed to qualify, naming the facts the app can't check; undefined when none was. */
export function assumedReason(impact: PopulationImpact, w: AssumedCoverageWords = assumedCoverageWords): string | undefined {
  if (!impact.assumedCoverage) return undefined;
  return w.reason(factList(impact.assumedCoverage.unchecked, w));
}

/** The note under a table of group or state figures, for whichever of its columns rest on the assumption. */
export function assumedTableNote(impact: PopulationImpact, w: AssumedCoverageWords = assumedCoverageWords): string | undefined {
  const notes = [canClaimUnknown(impact) ? w.tableCanClaim : '', isUpperBound(impact) ? w.tableBlocked : ''].filter(Boolean);
  return notes.length > 0 ? notes.join(' ') : undefined;
}
