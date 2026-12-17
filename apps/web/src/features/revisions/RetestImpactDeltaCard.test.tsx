import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ImpactDelta, PopulationImpact, RetestImpacts } from '@civic/core';
import { RetestImpactDeltaCard } from './RetestImpactDeltaCard';

const DELTA: ImpactDelta = {
  fromVersion: 1, toVersion: 2,
  eligibleHouseholdsDelta: -12_400, eligiblePctDelta: -4.2,
  blockedHouseholdsDelta: -8_100, blockedPctDelta: -2.7,
  notCoveredHouseholdsDelta: 0, notCoveredPctDelta: 0, unclearHouseholdsDelta: 0, unclearPctDelta: 0,
  byStateDelta: [],
};

/** One version's estimate with a given Can claim count; an assumedCoverage marks its Can claim as a minimum. */
function impactWith(households: number, pct: number, assumed: boolean): PopulationImpact {
  const count = { households, pct, sampleCount: 0 };
  const none = { households: 0, pct: 0, sampleCount: 0 };
  return {
    sampleSize: 10_000, totalHouseholds: 1_000_000, statesIncluded: [], byState: [], vulnerableGroups: [], dataYear: 2024,
    overall: { eligible: count, blocked: none, notCovered: none, unclear: none },
    ...(assumed ? { assumedCoverage: { unchecked: ['Vehicle ownership'], households: 5_000, pct: 0.5, blockedHouseholds: 2_000 } } : {}),
  };
}

/** Before (v1) and after (v2) estimates; the baseline is the before side. */
function impactsOf(before: PopulationImpact, after: PopulationImpact): RetestImpacts {
  return { baseline: { version: 1, impact: before }, before: { version: 1, impact: before }, after: { version: 2, impact: after } };
}

describe('RetestImpactDeltaCard', () => {
  it('shows the eligible and blocked changes as before when no household was assumed to qualify', () => {
    render(<RetestImpactDeltaCard delta={DELTA} />);
    expect(screen.getByText('-12,400 eligible households (-4.2 pp)')).toBeInTheDocument();
    expect(screen.getByText('-8,100 blocked households (-2.7 pp)')).toBeInTheDocument();
    expect(screen.queryByText(/upper bound|Upper bound|Can't be compared/)).not.toBeInTheDocument();
  });

  it('says Can claim cannot be compared and the Blocked change is an upper bound when households were assumed to qualify', () => {
    render(<RetestImpactDeltaCard delta={{ ...DELTA, assumedCoverage: true }} />);
    expect(screen.getByText("Can't be compared, because who qualifies can't be checked")).toBeInTheDocument();
    expect(screen.queryByText('-12,400 eligible households (-4.2 pp)')).not.toBeInTheDocument();
    expect(screen.getByText('Upper bound: -8,100 blocked households (-2.7 pp)')).toBeInTheDocument();
    expect(screen.getByText(/They are upper bounds: the true numbers can only be lower\./)).toBeInTheDocument();
  });

  it('shows both versions\' Can claim counts, the minimum marked "at least", when the estimates are at hand', () => {
    const impacts = impactsOf(impactWith(152_524, 52.1, false), impactWith(140_383, 47.9, true));
    render(<RetestImpactDeltaCard delta={{ ...DELTA, eligibleHouseholdsDelta: -12_141, assumedCoverage: true }} impacts={impacts} />);
    const value = screen.getByText('152,524 households (52.1%) in version 1, at least 140,383 households (47.9%) in version 2');
    expect(value).toBeInTheDocument();
    expect(screen.queryByText(/12,141/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Can't be compared/)).not.toBeInTheDocument();
    const tile = value.parentElement as HTMLElement;
    expect(tile.className).not.toMatch(/blocked/);
    expect(tile.className).toMatch(/border-hairline/);
    expect(screen.getByText(/^The version 2 Can claim figure is a minimum: .*They are upper bounds: the true numbers can only be lower\.$/)).toBeInTheDocument();
  });

  it('starts the value in sentence case and notes both minimums when both versions assumed who qualifies', () => {
    const impacts = impactsOf(impactWith(9_000, 3.1, true), impactWith(8_000, 2.8, true));
    render(<RetestImpactDeltaCard delta={{ ...DELTA, eligibleHouseholdsDelta: -1_000, assumedCoverage: true }} impacts={impacts} />);
    expect(screen.getByText('At least 9,000 households (3.1%) in version 1, at least 8,000 households (2.8%) in version 2')).toBeInTheDocument();
    expect(screen.getByText(/^Both Can claim figures are minimums/)).toBeInTheDocument();
  });

  it('still says Can claim cannot be compared when neither version has households that surely can claim', () => {
    const impacts = impactsOf(impactWith(0, 0, true), impactWith(0, 0, true));
    render(<RetestImpactDeltaCard delta={{ ...DELTA, eligibleHouseholdsDelta: 0, assumedCoverage: true }} impacts={impacts} />);
    expect(screen.getByText("Can't be compared, because who qualifies can't be checked")).toBeInTheDocument();
    expect(screen.queryByText(/is a minimum|are minimums/)).not.toBeInTheDocument();
  });

  it('ignores the estimates when no household was assumed to qualify', () => {
    const impacts = impactsOf(impactWith(152_524, 52.1, false), impactWith(140_124, 47.9, false));
    render(<RetestImpactDeltaCard delta={DELTA} impacts={impacts} />);
    expect(screen.getByText('-12,400 eligible households (-4.2 pp)')).toBeInTheDocument();
    expect(screen.queryByText(/in version 1|at least|Can't be compared/)).not.toBeInTheDocument();
  });
});
