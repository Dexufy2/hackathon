import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ImpactDelta } from '@civic/core';
import { RetestImpactDeltaCard } from './RetestImpactDeltaCard';

const DELTA: ImpactDelta = {
  fromVersion: 1, toVersion: 2,
  eligibleHouseholdsDelta: -12_400, eligiblePctDelta: -4.2,
  blockedHouseholdsDelta: -8_100, blockedPctDelta: -2.7,
  notCoveredHouseholdsDelta: 0, notCoveredPctDelta: 0, unclearHouseholdsDelta: 0, unclearPctDelta: 0,
  byStateDelta: [],
};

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
});
