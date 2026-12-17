import { describe, expect, it } from 'vitest';
import type { OutcomeCount, PopulationImpact } from '@civic/core';
import { assumedCoverageLines } from './reportFacts.js';

/** An estimate of 1,000,000 households with the given Can claim count and, optionally, households assumed to qualify. */
function impactOf(eligible: OutcomeCount, assumed: boolean): PopulationImpact {
  const count = (pct: number): OutcomeCount => ({ pct, households: pct * 10_000, sampleCount: pct });
  const overall = { eligible, blocked: count(15), notCovered: count(0), unclear: count(100 - 15 - eligible.pct) };
  return {
    sampleSize: 10_000, totalHouseholds: 1_000_000, statesIncluded: ['SWK'], dataYear: 2024, overall, byState: [], vulnerableGroups: [],
    ...(assumed ? { assumedCoverage: { unchecked: ['Occupation'], households: 600_000, pct: 60, blockedHouseholds: 90_000 } } : {}),
  };
}

const START = "Who qualifies depends on facts the app can't check: Occupation. The estimate assumed 600,000 households (60%) " +
  'qualify, to test their later steps. So Blocked is an upper bound: up to 90,000 of the Blocked households are Blocked ';

describe('assumedCoverageLines', () => {
  it('gives Can claim as a minimum when some households surely can claim', () => {
    const lines = assumedCoverageLines(impactOf({ pct: 25.5, households: 255_000, sampleCount: 2550 }, true));
    expect(lines).toEqual([`${START}only if they qualify. At least 255,000 households (25.5%) Can claim. More may qualify.`]);
  });

  it("says Can claim can't be estimated when no household surely can claim", () => {
    const lines = assumedCoverageLines(impactOf({ pct: 0, households: 0, sampleCount: 0 }, true));
    expect(lines).toEqual([`${START}only if they qualify, and how many households Can claim can't be estimated.`]);
  });

  it('gives the SKAS v2 after-side Can claim as a minimum, never as households losing their claim', () => {
    const impact: PopulationImpact = {
      ...impactOf({ pct: 21.6, households: 140_383, sampleCount: 2160 }, false),
      assumedCoverage: { unchecked: ['Student status'], households: 10_304, pct: 1.6, blockedHouseholds: 0 },
    };
    const [line] = assumedCoverageLines(impact);
    expect(line).toContain('At least 140,383 households (21.6%) Can claim. More may qualify.');
    expect(line).not.toMatch(/fewer|lost|12,141/);
  });

  it('adds nothing when no household was assumed to qualify, so the report keeps its words and hash', () => {
    expect(assumedCoverageLines(impactOf({ pct: 25.5, households: 255_000, sampleCount: 2550 }, false))).toEqual([]);
    expect(assumedCoverageLines(undefined)).toEqual([]);
  });
});
