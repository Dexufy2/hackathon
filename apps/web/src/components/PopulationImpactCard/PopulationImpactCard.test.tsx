import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { statusClassNames } from '@constants/theme';
import { DEFAULT_MICROSIM_COUNT, MICROSIM_CAVEAT, StateCodeSchema, type ImpactDelta, type PopulationImpact } from '@civic/core';
import { PopulationImpactCard } from './PopulationImpactCard';

function makeImpact(overrides: Partial<PopulationImpact> = {}): PopulationImpact {
  return {
    sampleSize: 100,
    totalHouseholds: 1_250_000,
    statesIncluded: ['SGR', 'SWK'],
    dataYear: 2024,
    overall: {
      eligible: { pct: 42.5, households: 531_250, sampleCount: 43 },
      blocked: { pct: 31.0, households: 387_500, sampleCount: 31 },
      notCovered: { pct: 16.5, households: 206_250, sampleCount: 16 },
      unclear: { pct: 10.0, households: 125_000, sampleCount: 10 },
    },
    byState: [
      {
        state: 'SGR',
        stateName: 'Selangor',
        totalHouseholds: 800_000,
        sampleSize: 60,
        outcomes: {
          eligible: { pct: 50.0, households: 400_000, sampleCount: 30 },
          blocked: { pct: 25.0, households: 200_000, sampleCount: 15 },
          notCovered: { pct: 15.0, households: 120_000, sampleCount: 9 },
          unclear: { pct: 10.0, households: 80_000, sampleCount: 6 },
        },
      },
      {
        state: 'SWK',
        stateName: 'Sarawak',
        totalHouseholds: 450_000,
        sampleSize: 40,
        outcomes: {
          eligible: { pct: 29.2, households: 131_250, sampleCount: 13 },
          blocked: { pct: 41.7, households: 187_500, sampleCount: 16 },
          notCovered: { pct: 19.2, households: 86_250, sampleCount: 7 },
          unclear: { pct: 10.0, households: 45_000, sampleCount: 4 },
        },
      },
    ],
    vulnerableGroups: [
      {
        key: 'hardcore_poverty',
        label: 'Hardcore poverty (Miskin Tegar)',
        labelBm: 'Miskin Tegar',
        sampleSize: 12,
        projectedHouseholds: 95_000,
        outcomes: {
          eligible: { pct: 25.0, households: 23_750, sampleCount: 3 },
          blocked: { pct: 66.7, households: 63_365, sampleCount: 8 },
          notCovered: { pct: 8.3, households: 7_885, sampleCount: 1 },
          unclear: { pct: 0, households: 0, sampleCount: 0 },
        },
      },
      {
        key: 'senior',
        label: 'Seniors (60+)',
        labelBm: 'Warga emas',
        sampleSize: 0,
        projectedHouseholds: 0,
        outcomes: {
          eligible: { pct: 0, households: 0, sampleCount: 0 },
          blocked: { pct: 0, households: 0, sampleCount: 0 },
          notCovered: { pct: 0, households: 0, sampleCount: 0 },
          unclear: { pct: 0, households: 0, sampleCount: 0 },
        },
      },
    ],
    ...overrides,
  };
}

const DELTA: ImpactDelta = {
  fromVersion: 1,
  toVersion: 2,
  eligibleHouseholdsDelta: 12_400,
  eligiblePctDelta: 4.2,
  blockedHouseholdsDelta: -8_100,
  blockedPctDelta: -2.7,
  notCoveredHouseholdsDelta: -4_300,
  notCoveredPctDelta: -1.5,
  unclearHouseholdsDelta: 0,
  unclearPctDelta: 0,
  byStateDelta: [],
};

describe('PopulationImpactCard', () => {
  it('renders projected percentages, household counts for the chosen states, and zero h3 headings', () => {
    render(<PopulationImpactCard impact={makeImpact()} />);
    const region = screen.getByRole('region', { name: 'Weighted population impact' });
    expect(region).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(within(region).getByText('From data')).toBeInTheDocument();
    expect(within(region).getByText('100 citizens · weighted to 1,250,000 households in Selangor and Sarawak · DOSM 2024')).toBeInTheDocument();
    expect(within(region).getByText('42.5%')).toBeInTheDocument();
    expect(within(region).getByText('531,250 households')).toBeInTheDocument();
    expect(within(region).getByText('31.0%')).toBeInTheDocument();
    expect(within(region).getByText('387,500 households')).toBeInTheDocument();
  });

  it('says Malaysian households only when every state was chosen', () => {
    render(<PopulationImpactCard impact={makeImpact({ statesIncluded: [...StateCodeSchema.options] })} />);
    expect(screen.getByText('Estimated Malaysian households, OpenDOSM weighted')).toBeInTheDocument();
    expect(screen.getByText('100 citizens · weighted to 1,250,000 Malaysian households · DOSM 2024')).toBeInTheDocument();
  });

  it('renders vulnerable groups with sampleSize > 0 and omits empty groups', () => {
    render(<PopulationImpactCard impact={makeImpact()} />);
    expect(screen.getByText('Vulnerable groups')).toBeInTheDocument();
    expect(screen.getByText('Hardcore poverty (Miskin Tegar)')).toBeInTheDocument();
    expect(screen.getByText('95,000')).toBeInTheDocument();
    expect(screen.getByText('66.7%')).toBeInTheDocument();
    expect(screen.queryByText('Seniors (60+)')).not.toBeInTheDocument();
  });

  it('renders multi-state breakdown when more than one state is present, and hides it for single-state runs', () => {
    const { rerender } = render(<PopulationImpactCard impact={makeImpact()} />);
    expect(screen.getByText('By state')).toBeInTheDocument();
    expect(screen.getByText('Selangor')).toBeInTheDocument();
    expect(screen.getByText('Sarawak')).toBeInTheDocument();

    rerender(<PopulationImpactCard impact={makeImpact({ byState: [makeImpact().byState[0]!] })} />);
    expect(screen.queryByText('By state')).not.toBeInTheDocument();
  });

  it('renders Before vs. After delta banner when delta is provided', () => {
    render(<PopulationImpactCard impact={makeImpact()} delta={DELTA} />);
    expect(screen.getByText('Change from version 1 to version 2')).toBeInTheDocument();
    expect(screen.getByText('+12,400 eligible households (+4.2 pp)')).toBeInTheDocument();
    expect(screen.getByText('-8,100 blocked households (-2.7 pp)')).toBeInTheDocument();
  });

  it('renders 10,000-profile statistical microsimulation badge, subtitle, and methodological caveat with zero h3 headings', () => {
    render(
      <PopulationImpactCard
        impact={makeImpact({
          sampleSize: DEFAULT_MICROSIM_COUNT,
          method: 'statistical_microsimulation',
          caveat: MICROSIM_CAVEAT,
        })}
      />,
    );
    const region = screen.getByRole('region', { name: '10,000 households (statistical estimate)' });
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
    expect(
      within(region).getByText('How many households in Selangor and Sarawak would be affected, estimated from DOSM data'),
    ).toBeInTheDocument();
    expect(
      within(region).getByText('10,000 DOSM-based households · weighted to 1,250,000 households in Selangor and Sarawak · DOSM 2024'),
    ).toBeInTheDocument();
    expect(within(region).getByText(MICROSIM_CAVEAT)).toBeInTheDocument();
  });

  it('words an estimate that assumed every household qualifies as an upper bound, with no Can claim figure', () => {
    const none = { pct: 0, households: 0, sampleCount: 0 };
    const assumed = makeImpact({
      overall: { eligible: none, blocked: { pct: 31.0, households: 387_500, sampleCount: 31 }, notCovered: none, unclear: { pct: 69.0, households: 862_500, sampleCount: 69 } },
      assumedCoverage: { unchecked: ['Vehicle ownership', 'Occupation'], households: 1_250_000, pct: 100, blockedHouseholds: 387_500 },
    });
    render(<PopulationImpactCard impact={assumed} delta={{ ...DELTA, assumedCoverage: true }} />);
    const region = screen.getByRole('region', { name: 'Weighted population impact' });
    expect(within(region).getByText("Can't be estimated: who qualifies can't be checked")).toBeInTheDocument();
    expect(within(region).queryByText('531,250 households')).not.toBeInTheDocument();
    expect(within(region).getByText('Up to 387,500 households (31.0%) could face barriers if they qualify.')).toBeInTheDocument();
    expect(within(region).getByText(/^Who qualifies depends on facts the app can't check: vehicle ownership, occupation\./)).toBeInTheDocument();
    expect(within(region).getAllByText(/Blocked shares include households assumed to qualify/)).toHaveLength(2);
    // The group and state tables show a dash, read out as "Can't be estimated", never a 0.0% Can claim figure.
    const tables = within(region).getAllByRole('table');
    expect(tables).toHaveLength(2);
    for (const table of tables) {
      for (const row of within(table).getAllByRole('row').slice(1)) {
        expect(within(row).getAllByRole('cell')[2]).toHaveTextContent("—Can't be estimated");
      }
    }
    // The change between versions: Can claim can't be compared, and Blocked is a change in an upper bound.
    expect(within(region).getByText("Eligible (Can claim): Can't be compared, because who qualifies can't be checked")).toBeInTheDocument();
    expect(within(region).queryByText('+12,400 eligible households (+4.2 pp)')).not.toBeInTheDocument();
    expect(within(region).getByText('Upper bound: -8,100 blocked households (-2.7 pp)')).toBeInTheDocument();
    expect(within(region).getByText(/They are upper bounds: the true numbers can only be lower\./)).toBeInTheDocument();
  });

  it('shows both versions\' Can claim counts, marked "at least", and no computed change when some households surely can claim on each side', () => {
    const assumed = makeImpact({
      assumedCoverage: { unchecked: ['Occupation'], households: 400_000, pct: 32, blockedHouseholds: 100_000 },
    });
    render(<PopulationImpactCard impact={assumed} delta={{ ...DELTA, assumedCoverage: true }} />);
    const region = screen.getByRole('region', { name: 'Weighted population impact' });
    // The tile keeps its figure: 531,250 households can claim, a firm minimum.
    expect(within(region).getByText('531,250 households')).toBeInTheDocument();
    expect(within(region).getByText(
      'Eligible (Can claim): at least 518,850 households (38.3%) in version 1, at least 531,250 households (42.5%) in version 2',
    )).toBeInTheDocument();
    expect(within(region).queryByText(/Can't be compared|Can't be estimated/)).not.toBeInTheDocument();
    expect(within(region).queryByText(/\+12,400 eligible/)).not.toBeInTheDocument();
    expect(within(region).getByText(/^Both Can claim figures are minimums: they count only households that surely qualify\. More may qualify\. Blocked figures/)).toBeInTheDocument();
  });

  it('never shows a computed Can claim drop when the after side is a minimum (SKAS v1 to v2)', () => {
    const after = makeImpact({
      overall: { ...makeImpact().overall, eligible: { pct: 21.6, households: 140_383, sampleCount: 2160 } },
      assumedCoverage: { unchecked: ['Student status'], households: 10_304, pct: 1.6, blockedHouseholds: 0 },
    });
    render(<PopulationImpactCard impact={after} delta={{ ...DELTA, eligibleHouseholdsDelta: -12_141, eligiblePctDelta: -1.9, assumedCoverage: true }} />);
    const region = screen.getByRole('region', { name: 'Weighted population impact' });
    const value = within(region).getByText(/^Eligible \(Can claim\): /);
    expect(value).toHaveTextContent('at least 152,524 households (23.5%) in version 1, at least 140,383 households (21.6%) in version 2');
    expect(value).not.toHaveTextContent(/12,141/);
    expect(value).not.toHaveClass(statusClassNames.blocked.ink);
  });

  it('adds no upper-bound words when no household was assumed to qualify', () => {
    render(<PopulationImpactCard impact={makeImpact()} delta={DELTA} />);
    expect(screen.queryByText(/if they qualify|upper bound|Upper bound|Can't be estimated|Can't be compared|Who qualifies/)).not.toBeInTheDocument();
  });

  it('renders caveat when provided without statistical_microsimulation method', () => {
    const customCaveat = 'Custom methodological caveat for synthetic households.';
    render(<PopulationImpactCard impact={makeImpact({ caveat: customCaveat })} />);
    expect(screen.getByText(customCaveat)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });
});
