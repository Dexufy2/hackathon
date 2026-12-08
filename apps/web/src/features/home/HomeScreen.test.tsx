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
  it('shows the empty workspace and links to the complete library', () => {
    renderHome();
    expect(screen.getByText('No unfinished policy checks.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all policies (0)' })).toHaveAttribute('href', '/policies');
  });

  it('features the unfinished assessment and excludes it from the recent table', () => {
    renderHome({ tests: ROWS });
    expect(within(screen.getByRole('region', { name: 'Continue working' })).getByRole('heading', { name: 'Bantuan Tunai' })).toBeVisible();
    const recent = screen.getByRole('table');
    expect(within(recent).getByRole('link', { name: 'SKAS 2026' })).toHaveAttribute('href', '/projects/p-2');
    expect(within(recent).queryByText('Bantuan Tunai')).toBeNull();
  });

  it('uses the most recently opened unfinished policy ahead of modification order', () => {
    renderHome({ tests: [
      { ...ROWS[1]!, id: 'older', name: 'Most recently opened', lastOpened: '2026-12-08T05:00:00Z' },
      { ...ROWS[1]!, id: 'newer', name: 'Latest modification', createdAt: '2026-12-07T05:00:00Z' },
    ] });
    expect(within(screen.getByRole('region', { name: 'Continue working' })).getByText('Most recently opened')).toBeVisible();
    expect(within(screen.getByRole('table')).getByText('Latest modification')).toBeVisible();
  });

  it('offers Try again when the list could not load', async () => {
    const onRetryList = vi.fn();
    renderHome({ listStatus: 'failed', onRetryList });
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetryList).toHaveBeenCalledOnce();
  });
});
