import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fixtureModel, type Citizen, type Journey, type Outcome, type Run, type StateCode } from '@civic/core';
import { CITIZENS_PER_PAGE, CitizenBrowser } from './CitizenBrowser';

const MODEL = fixtureModel(['app']);
const STATES: StateCode[] = ['SGR', 'SWK', 'SBH', 'KUL', 'PNG'];
const OUTCOMES: Outcome[] = ['route_open', 'blocked', 'excluded', 'unknown'];

function buildDataset(count: number): { citizens: Citizen[]; run: Run } {
  const citizens: Citizen[] = [];
  const journeys: Journey[] = [];
  for (let i = 0; i < count; i += 1) {
    const id = `CZ-${String(i + 1).padStart(3, '0')}`;
    const state = STATES[i % STATES.length]!;
    const outcome = OUTCOMES[i % OUTCOMES.length]!;
    citizens.push({
      id,
      name: `Citizen ${String(i + 1).padStart(3, '0')}`,
      story: `Lived story for ${id} in ${state}.`,
      origin: 'stratified',
      round: 1,
      createdInVersion: 1,
      facts: [
        { key: 'state', value: state, source: 'data' },
        { key: 'householdIncome', value: 2500 + i * 10, source: 'data' },
        { key: 'age', value: 30 + (i % 45), source: 'data' },
      ],
    });
    journeys.push({
      citizenId: id,
      version: 1,
      outcome,
      steps: [{ label: 'Checked clause 10', clauseId: '10', result: outcome === 'route_open' ? 'pass' : 'fail', detail: 'App check' }],
      simulation:
        outcome === 'blocked'
          ? {
              practicalBarriers: [`Barrier for ${id}`],
              unclearClauseNote: `Clarify clause 10 for ${id}`,
              clauseIds: ['10'],
              flag: 'procedural_barrier',
            }
          : undefined,
    });
  }
  const run: Run = {
    id: 'run-105',
    version: 1,
    status: 'done',
    rounds: 1,
    journeys,
    coverage: { total: 52, covered: 48, noData: 2, uncovered: [] },
    stopReason: 'All situations tested',
    startedAt: '2026-12-06T09:00:00.000Z',
    costUsd: 0.25,
  };
  return { citizens, run };
}

describe('CitizenBrowser', () => {
  it('paginates 105 citizens at 20 per page and navigates between pages', async () => {
    const user = userEvent.setup();
    const { citizens, run } = buildDataset(105);
    render(<CitizenBrowser citizens={citizens} run={run} model={MODEL} />);

    const region = screen.getByRole('region', { name: 'All tested citizens' });
    expect(within(region).getByText('Showing 1–20 of 105 citizens')).toBeInTheDocument();
    expect(within(region).getByText('Page 1 of 6')).toBeInTheDocument();
    expect(within(region).getAllByRole('button', { name: /Citizen \d{3}/ })).toHaveLength(CITIZENS_PER_PAGE);
    expect(within(region).getByText('Citizen 001')).toBeInTheDocument();
    expect(within(region).queryByText('Citizen 021')).not.toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Previous' })).toBeDisabled();

    await user.click(within(region).getByRole('button', { name: 'Next' }));
    expect(within(region).getByText('Showing 21–40 of 105 citizens')).toBeInTheDocument();
    expect(within(region).getByText('Page 2 of 6')).toBeInTheDocument();
    expect(within(region).getByText('Citizen 021')).toBeInTheDocument();
    expect(within(region).queryByText('Citizen 001')).not.toBeInTheDocument();

    // Navigate to final page (page 6: 101–105)
    for (let i = 2; i < 6; i += 1) {
      await user.click(within(region).getByRole('button', { name: 'Next' }));
    }
    expect(within(region).getByText('Showing 101–105 of 105 citizens')).toBeInTheDocument();
    expect(within(region).getByText('Page 6 of 6')).toBeInTheDocument();
    expect(within(region).getAllByRole('button', { name: /Citizen \d{3}/ })).toHaveLength(5);
    expect(within(region).getByRole('button', { name: 'Next' })).toBeDisabled();

    await user.click(within(region).getByRole('button', { name: 'Previous' }));
    expect(within(region).getByText('Page 5 of 6')).toBeInTheDocument();
  });

  it('filters by outcome and state, resets to page 1, and clears filters back to 105 citizens', async () => {
    const user = userEvent.setup();
    const { citizens, run } = buildDataset(105);
    render(<CitizenBrowser citizens={citizens} run={run} model={MODEL} />);

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Page 2 of 6')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by outcome' }), 'blocked');
    // 105 items, i % 4 === 1 => 26 blocked citizens -> page 1 of 2
    expect(screen.getByText('Showing 1–20 of 26 citizens')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by state' }), 'SWK');
    // i % 4 === 1 and i % 5 === 1 => i % 20 === 1 -> 1, 21, 41, 61, 81, 101 (6 citizens)
    expect(screen.getByText('Showing 1–6 of 6 citizens')).toBeInTheDocument();
    expect(screen.queryByText(/Page \d+ of/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Showing 1–20 of 105 citizens')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 6')).toBeInTheDocument();
  });

  it('opens inline CitizenCard with OpenDOSM facts and AI simulation barriers when clicking a citizen row', async () => {
    const user = userEvent.setup();
    const { citizens, run } = buildDataset(105);
    render(<CitizenBrowser citizens={citizens} run={run} model={MODEL} />);

    // Citizen 002 has index 1 -> blocked with simulation barrier
    await user.click(screen.getByRole('button', { name: /Citizen 002/ }));
    expect(screen.getByRole('heading', { name: /Citizen 002/ })).toBeInTheDocument();
    expect(screen.getByText('Lived story for CZ-002 in SWK.')).toBeInTheDocument();
    expect(screen.getByText('Barrier for CZ-002')).toBeInTheDocument();
    expect(screen.getByText('Clarify clause 10 for CZ-002')).toBeInTheDocument();
    expect(screen.getAllByText('From data').length).toBeGreaterThan(0);

    // Clicking again closes it
    await user.click(screen.getByRole('button', { name: /Citizen 002/ }));
    expect(screen.queryByRole('heading', { name: /Citizen 002/ })).not.toBeInTheDocument();
  });
});
