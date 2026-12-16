import { describe, expect, it } from 'vitest';
import type { OutcomeBreakdown, PopulationImpact } from '@civic/core';
import { assumedBarriersSentence, assumedReason, assumedTableNote, canClaimUnknown, factList, isUpperBound } from './assumedCoverage';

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

  it('lists facts mid-sentence, the first three then a count', () => {
    expect(factList(['BUDI Individu status', 'MyKad address'])).toBe('BUDI Individu status, MyKad address');
    expect(factList(['Age', 'Income', 'Occupation', 'Vehicle ownership', 'Land title'])).toBe('age, income, occupation and 2 more');
  });
});
