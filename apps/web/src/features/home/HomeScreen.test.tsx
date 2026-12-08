import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { HomeScreen, type HomeScreenProps } from './HomeScreen';
import type { TestRow } from './useTestList';

/** The Dashboard's props with an empty, loaded list and a spy retry, changed by the given fields. */
function props(fields: Partial<HomeScreenProps> = {}): HomeScreenProps {
  return { tests: [], listStatus: 'ready', onRetryList: vi.fn(), ...fields };
}

/** Draws the Dashboard inside a router, since its rows and actions are links. */
function renderHome(fields: Partial<HomeScreenProps> = {}) {
  return render(
    <MemoryRouter>
      <HomeScreen {...props(fields)} />
    </MemoryRouter>,
  );
}

const ROWS: TestRow[] = [
  {
    id: 'p-2', name: 'SKAS 2026', createdAt: '2026-12-06T03:00:00.000Z', detail: 'ready',
    facts: { step: 'issues', status: 'v1 · 2 open issues', openIssues: 2, hasReport: true, tone: 'attention', pdfName: 'skas.pdf' },
  },
  {
    id: 'p-1', name: 'Bantuan Tunai', createdAt: '2026-12-05T03:00:00.000Z', detail: 'ready',
    facts: { step: 'prepare', status: 'Reading to confirm', openIssues: 0, hasReport: false, tone: 'neutral' },
  },
];

describe('HomeScreen', () => {
  it('leads with New Policy Check, linking to Policy Selection, and shows empty state when no checks exist', () => {
    renderHome();
    expect(screen.getByText('No policy checks yet')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Workspace summary' })).not.toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'New Policy Check' })) expect(link).toHaveAttribute('href', '/new');
  });

  it('shows workspace summary figures read from saved policy checks', () => {
    renderHome({ tests: ROWS });
    const summary = screen.getByRole('region', { name: 'Workspace summary' });
    expect(within(summary).getByText('Policy checks').closest('div')).toHaveTextContent('2');
    expect(within(summary).getByText('Open issues').closest('div')).toHaveTextContent('2');
    expect(within(summary).getByText('Reports written').closest('div')).toHaveTextContent('1');
  });

  it('shows a quiet loading indicator in summary metrics while project details are still loading', () => {
    renderHome({
      tests: [
        ROWS[0]!,
        { id: 'p-3', name: 'Loading Check', createdAt: '2026-12-07T03:00:00.000Z', detail: 'loading' },
      ],
    });
    const summary = screen.getByRole('region', { name: 'Workspace summary' });
    expect(within(summary).getByText('Policy checks').closest('div')).toHaveTextContent('2');
    expect(within(summary).getAllByText('Still counting')).toHaveLength(2);
  });

  it('lists each policy check with its step, status, day and Continue', () => {
    renderHome({ tests: ROWS });
    expect(screen.getByText('2 policy checks')).toBeInTheDocument();
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('SKAS 2026');
    expect(rows[0]).toHaveTextContent('Step 4 · Issues');
    expect(rows[0]).toHaveTextContent('v1 · 2 open issues');
    expect(rows[0]).toHaveTextContent('6 Dec 2026');
    expect(within(rows[0]!).getByRole('link', { name: 'Continue SKAS 2026' })).toHaveAttribute('href', '/projects/p-2');
  });

  it('filters by search, clears on Escape, and offers Clear search when nothing matches', async () => {
    renderHome({ tests: ROWS });
    const search = screen.getByRole('searchbox', { name: 'Search policy checks' });
    await userEvent.type(search, 'prepare');
    expect(screen.getByText('Showing 1 of 2 policy checks')).toBeInTheDocument();

    await userEvent.keyboard('{Escape}');
    expect(search).toHaveValue('');
    expect(screen.getByText('2 policy checks')).toBeInTheDocument();

    await userEvent.type(search, 'zzz');
    expect(screen.getByText('Showing 0 of 2 policy checks')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear search' }).at(-1)!);
    expect(screen.getByText('2 policy checks')).toBeInTheDocument();
  });

  it('offers Try again when the list could not load', async () => {
    const onRetryList = vi.fn();
    renderHome({ listStatus: 'failed', onRetryList });
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetryList).toHaveBeenCalledOnce();
  });
});
