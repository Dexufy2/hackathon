import { describe, expect, it } from 'vitest';
import type { ImpactDelta, OutcomeBreakdown, PopulationImpact } from '@civic/core';
import {
  assumedBarriersSentence, assumedCanClaimChange, assumedReason, assumedTableNote, canClaimMinimumNote, canClaimOf,
  canClaimSides, canClaimUnknown, factList, hasCanClaimSides, isUpperBound,
} from './assumedCoverage';

/** A breakdown with the given shares of 1,000 households. */
function breakdown(can: number, blocked: number, notCovered: number, unclear: number): OutcomeBreakdown {
  const count = (pct: number) => ({ pct, households: pct * 10, sampleCount: pct });
  return { eligible: count(can), blocked: count(blocked), notCovered: count(notCovered), unclear: count(unclear) };
}

/** An estimate of 1,000 households with the given overall breakdown and assumed coverage. */
function impactOf(overall: OutcomeBreakdown, assumedCoverage?: PopulationImpact['assumedCoverage']): PopulationImpact {
  return {
    sampleSize: 10_000, totalHouseholds: 1_000, statesIncluded: ['SBH'], dataYear: 2024, method: 'statistical_microsimulation',
    overall, byState: [], vulnerableGroups: [], ...(assumedCoverage ? { assumedCoverage } : {}),
  };
}

const FACTS = ['Vehicle ownership', 'Registration with an agency or registry', 'Occupation', 'Age'];
const WHY = 'Those households are assumed to qualify only to test the later steps, so none is counted as Can claim.';

describe('assumedCoverage', () => {
  it('says "up to … if they qualify" when every Blocked household was assumed to qualify, and names the facts', () => {
    const impact = impactOf(breakdown(0, 15, 0, 85), { unchecked: FACTS, households: 1_000, pct: 100, blockedHouseholds: 150 });
    expect(assumedBarriersSentence(impact)).toBe('Up to 150 households (15.0%) could face barriers if they qualify.');
    expect(assumedReason(impact)).toBe(
      `Who qualifies depends on facts the app can't check: vehicle ownership, registration with an agency or registry, occupation and 1 more. ${WHY}`,
    );
    expect(isUpperBound(impact)).toBe(true);
    expect(canClaimUnknown(impact)).toBe(true);
    expect(assumedTableNote(impact)).toBe(
      "Can claim can't be estimated, because who qualifies can't be checked. Blocked shares include households assumed to qualify, so each is the most it could be.",
    );
  });

  it('says "including up to M only if they qualify" when only some Blocked households were assumed to qualify', () => {
    const impact = impactOf(breakdown(20, 15, 0, 65), { unchecked: ['Occupation'], households: 600, pct: 60, blockedHouseholds: 90 });
    expect(assumedBarriersSentence(impact)).toBe('An estimated 150 households (15.0%) could face barriers, including up to 90 only if they qualify.');
    expect(assumedReason(impact)).toBe(`Who qualifies depends on facts the app can't check: occupation. ${WHY}`);
    expect(canClaimUnknown(impact)).toBe(false);
  });

  it('adds nothing when no household was assumed to qualify, so every screen reads as before', () => {
    const impact = impactOf(breakdown(80, 15, 0, 5));
    expect(assumedBarriersSentence(impact)).toBeUndefined();
    expect(assumedReason(impact)).toBeUndefined();
    expect(assumedTableNote(impact)).toBeUndefined();
    expect(isUpperBound(impact)).toBe(false);
    expect(canClaimUnknown(impact)).toBe(false);
  });

  it('never writes "including up to 0": with no assumed household Blocked, the Blocked figure is no upper bound', () => {
    const impact = impactOf(breakdown(0, 15, 0, 85), { unchecked: [], households: 850, pct: 85, blockedHouseholds: 0 });
    expect(isUpperBound(impact)).toBe(false);
    expect(assumedBarriersSentence(impact)).toBeUndefined();
    expect(assumedReason(impact)).toBe(`Who qualifies depends on facts the app can't check. ${WHY}`);
  });

  describe('a change where households were assumed to qualify', () => {
    const assumed = { unchecked: ['Occupation'], households: 600, pct: 60, blockedHouseholds: 90 };
    /** A change from version 1 to 2 that added the given Can claim households and percentage points. */
    function deltaOf(eligibleHouseholdsDelta: number, eligiblePctDelta: number): ImpactDelta {
      return {
        fromVersion: 1, toVersion: 2, eligibleHouseholdsDelta, eligiblePctDelta, blockedHouseholdsDelta: 0, blockedPctDelta: 0,
        notCoveredHouseholdsDelta: 0, notCoveredPctDelta: 0, unclearHouseholdsDelta: 0, unclearPctDelta: 0, byStateDelta: [],
        assumedCoverage: true,
      };
    }

    it('shows both Can claim counts, each marked "at least", when both versions have some and only the after side is at hand', () => {
      const sides = canClaimSides(impactOf(breakdown(30, 15, 0, 55), assumed), deltaOf(100, 10));
      expect(sides.before).toEqual({ version: 1, households: 200, pct: 20, minimum: true });
      expect(hasCanClaimSides(sides.before, sides.after)).toBe(true);
      expect(assumedCanClaimChange(sides.before, sides.after)).toBe('at least 200 households (20.0%) in version 1, at least 300 households (30.0%) in version 2');
      expect(canClaimMinimumNote(sides.before, sides.after)).toBe('Both Can claim figures are minimums: they count only households that surely qualify. More may qualify.');
    });

    it('shows an exact before and a minimum after as two plain values, never a computed drop (SKAS v1 to v2)', () => {
      // Version 2 added an exclusion the app can't check, so its 140,383 is a minimum; version 1's 152,524 is exact.
      const before = canClaimOf(impactOf({ ...breakdown(0, 0, 0, 0), eligible: { pct: 23.5, households: 152_524, sampleCount: 2350 } }), 1);
      const after = canClaimOf(impactOf(
        { ...breakdown(0, 0, 0, 0), eligible: { pct: 21.6, households: 140_383, sampleCount: 2160 } },
        { unchecked: ['Student status'], households: 10_304, pct: 1.6, blockedHouseholds: 0 },
      ), 2);
      const value = assumedCanClaimChange(before, after);
      expect(value).toBe('152,524 households (23.5%) in version 1, at least 140,383 households (21.6%) in version 2');
      expect(value).not.toMatch(/12,141|-|−/);
      expect(canClaimMinimumNote(before, after)).toBe(
        'The version 2 Can claim figure is a minimum: it counts only households that surely qualify. More may qualify.',
      );
    });

    it("says can't be compared when either version has no household that surely can claim", () => {
      const fromNone = canClaimSides(impactOf(breakdown(30, 15, 0, 55), assumed), deltaOf(300, 30));
      expect(assumedCanClaimChange(fromNone.before, fromNone.after)).toBe("Can't be compared, because who qualifies can't be checked");
      expect(canClaimMinimumNote(fromNone.before, fromNone.after)).toBeUndefined();
      const toNone = canClaimSides(impactOf(breakdown(0, 15, 0, 85), assumed), deltaOf(-200, -20));
      expect(hasCanClaimSides(toNone.before, toNone.after)).toBe(false);
      expect(assumedCanClaimChange(toNone.before, toNone.after)).toBe("Can't be compared, because who qualifies can't be checked");
    });
  });

  it('lists facts mid-sentence, the first three then a count', () => {
    expect(factList(['BUDI Individu status', 'MyKad address'])).toBe('BUDI Individu status, MyKad address');
    expect(factList(['Age', 'Income', 'Occupation', 'Vehicle ownership', 'Land title'])).toBe('age, income, occupation and 2 more');
  });
});
