import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EvidencePanel } from './EvidencePanel';
import type { PlaceEvidence, PlaceFigures } from './populationTypes';

const SARAWAK: PlaceEvidence = {
  code: 'SWK', name: 'Sarawak', incomeYear: 2024,
  households: { year: 2024, count: 656300 },
  shareBelow: { lowerPct: 41, upperPct: 42 },
  householdsBelow: { lower: 269083, upper: 275646 },
  internetAccessPct: { year: 2025, value: 91.7 },
  sources: [
    'https://open.dosm.gov.my/data-catalogue/hies_state_percentile (2024)',
    'https://open.dosm.gov.my/data-catalogue/hh_profile_state (2024)',
    'https://open.dosm.gov.my/data-catalogue/hh_access_internet (2025)',
  ],
  unknowns: ['How many of these households can use the app', 'How far people live from a counter'],
};

const READY: PlaceFigures = { status: 'ready', incomeLimit: { op: '<', value: 4670 }, byPlace: { SWK: SARAWAK } };

/** The block of one figure, found by its label. */
function figure(label: string): HTMLElement {
  const term = screen.getByText(label, { selector: 'dt' });
  return term.parentElement as HTMLElement;
}

describe('EvidencePanel', () => {
  it('shows households, the share under the income line and internet access, each with its year, source and From data tag', () => {
    render(<EvidencePanel place="SWK" figures={READY} onRetry={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Sarawak (SWK)' })).toBeInTheDocument();

    const households = figure('Households');
    expect(within(households).getByText('656,300 households')).toBeInTheDocument();
    expect(within(households).getByText('From data')).toBeInTheDocument();
    expect(within(households).getByRole('link', { name: 'DOSM household profile' })).toHaveAttribute('href', 'https://open.dosm.gov.my/data-catalogue/hh_profile_state');
    expect(households).toHaveTextContent('2024 · DOSM household profile');

    const income = figure('Household income');
    expect(within(income).getByText('About 4 in 10 households here earn under RM4,670 a month')).toBeInTheDocument();
    expect(within(income).getByText('41% to 42% of households, or 269,083 to 275,646 households')).toBeInTheDocument();
    expect(within(income).getByText('From data')).toBeInTheDocument();
    expect(income).toHaveTextContent('2024 · DOSM household income survey');

    const internet = figure('Internet access');
    expect(within(internet).getByText('91.7% of households')).toBeInTheDocument();
    expect(within(internet).getByText('From data')).toBeInTheDocument();
    expect(internet).toHaveTextContent('2025 · DOSM household internet access');
  });

  it('lists what we don\'t know', () => {
    render(<EvidencePanel place="SWK" figures={READY} onRetry={() => {}} />);
    const unknowns = screen.getByRole('region', { name: "What we don't know" });
    expect(within(unknowns).getAllByRole('listitem').map((item) => item.textContent)).toEqual(SARAWAK.unknowns);
  });

  it('says the line plainly when the policy lets in incomes up to and including it', () => {
    render(<EvidencePanel place="SWK" figures={{ ...READY, incomeLimit: { op: '<=', value: 4670 } }} onRetry={() => {}} />);
    expect(screen.getByText('About 4 in 10 households here earn RM4,670 or less a month')).toBeInTheDocument();
  });

  it('asks the officer to point at a place before one is in focus', () => {
    render(<EvidencePanel place={null} figures={READY} onRetry={() => {}} />);
    expect(screen.getByText('Point at a place to see its official figures.')).toBeInTheDocument();
  });

  it('names the place while its figures load, and offers Try again when they fail', async () => {
    const onRetry = vi.fn();
    const { rerender } = render(<EvidencePanel place="SWK" figures={{ ...READY, status: 'loading', byPlace: {} }} onRetry={onRetry} />);
    expect(screen.getByText('Loading figures for Sarawak')).toBeInTheDocument();

    rerender(<EvidencePanel place="SWK" figures={{ ...READY, status: 'failed', byPlace: {} }} onRetry={onRetry} />);
    expect(screen.getByText("We couldn't load figures for Sarawak. Press Try again.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
