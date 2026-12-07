import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { ListedIssue } from '@domain/issues';
import { IssuesScreen } from './IssuesScreen';

/** One listed issue; every field can be overridden. */
function listed(overrides: Partial<ListedIssue> & Pick<ListedIssue, 'id'>): ListedIssue {
  return {
    key: `10:${overrides.id}`, kind: 'no_route', severity: 'critical', type: 'confirmed', title: 'No way to acknowledge without the app',
    clauseId: '10', witnessIds: ['H2', 'H3'], firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }],
    ...overrides,
  };
}

const ISSUES: ListedIssue[] = [
  listed({ id: 'CZ-001', witnessIds: Array.from({ length: 12 }, (_, i) => `H${i}`) }),
  listed({ id: 'CZ-002', severity: 'medium', type: 'judgement', title: 'Bedridden recipients are not told how', clauseId: '12', witnessIds: ['H4'] }),
  listed({ id: 'CZ-003', severity: 'low', type: 'judgement', title: '"Sarawakian" is not defined', clauseId: '2', status: 'fixed' }),
];

/** Renders the screen with its rows, which are links, inside a router. */
function renderList(selectedId?: string) {
  return render(
    <MemoryRouter>
      <IssuesScreen issues={ISSUES} selectedId={selectedId} />
    </MemoryRouter>,
  );
}

describe('IssuesScreen', () => {
  it('shows the empty state with the coverage warning', () => {
    render(<IssuesScreen issues={[]} />);
    expect(screen.getByText('No issues found in what we tested. Check What we did not test before you rely on this.')).toBeVisible();
  });

  it('offers What we did not test from the empty state, as its own button', async () => {
    const onOpenUntested = vi.fn();
    render(<IssuesScreen issues={[]} onOpenUntested={onOpenUntested} />);
    await userEvent.click(screen.getByRole('button', { name: 'Open What we did not test' }));
    expect(onOpenUntested).toHaveBeenCalledOnce();
  });

  it('shows each row with its severity, title, clause chip, reach, type and status, and marks the open one', () => {
    renderList('CZ-002');
    const rows = within(screen.getByRole('list', { name: '3 issues' })).getAllByRole('link');
    expect(rows).toHaveLength(3);
    const first = rows[0]!;
    expect(within(first).getByText('Critical')).toBeInTheDocument();
    expect(within(first).getByText('CZ-001')).toBeInTheDocument();
    expect(within(first).getByText('New')).toBeInTheDocument();
    expect(within(first).getByText('No way to acknowledge without the app')).toBeInTheDocument();
    expect(within(first).getByText('Clause 10')).toBeInTheDocument();
    expect(within(first).getByText('Affects 12 test citizens')).toBeInTheDocument();
    expect(within(first).getByText('Confirmed by rules')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Affects 1 test citizen')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Needs your judgement')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Fixed')).toBeInTheDocument();
    expect(rows[1]).toHaveAttribute('aria-current', 'page');
    expect(rows[0]).not.toHaveAttribute('aria-current');
    expect(first).toHaveAttribute('href', '/CZ-001');
  });

  it('keeps the focus ring visible on the open row, inside its blue marker rather than on top of it', () => {
    renderList('CZ-002');
    const [closed, open] = screen.getAllByRole('link');
    expect(open).toHaveClass('focus-visible:-outline-offset-[6px]');
    expect(open).not.toHaveClass('focus-visible:-outline-offset-2');
    expect(closed).toHaveClass('focus-visible:-outline-offset-2');
  });

  it('counts only the test citizens still in the test, as Who this affects does', () => {
    render(
      <MemoryRouter>
        <IssuesScreen issues={ISSUES} citizensInTest={new Set(['H0', 'H1', 'H4'])} />
      </MemoryRouter>,
    );
    const rows = screen.getAllByRole('link');
    expect(within(rows[0]!).getByText('Affects 3 test citizens')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Affects 1 test citizen')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Affects 0 test citizens')).toBeInTheDocument();
  });

  it('narrows the list by type and status, says when nothing matches, and clears the filters', async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole('button', { name: /More filters/ }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by type' }), 'Needs your judgement');
    expect(screen.getByRole('heading', { level: 2, name: '2 of 3 issues' })).toBeInTheDocument();
    expect(screen.queryByText('No way to acknowledge without the app')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by severity' }), 'Critical');
    expect(screen.getByText('No issues match these filters. Press Clear filters to see all 3.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('heading', { level: 2, name: '3 issues' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Filter by severity' })).toHaveFocus();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by status' }), 'Fixed');
    expect(screen.getByRole('heading', { level: 2, name: '1 of 3 issues' })).toBeInTheDocument();
    expect(screen.getByText('"Sarawakian" is not defined')).toBeInTheDocument();
  });

  it('provides one-click triage summary chips with live counts that filter and toggle cleanly', async () => {
    const user = userEvent.setup();
    renderList();
    const quickFilters = screen.getByRole('group', { name: 'Quick filters' });
    const criticalChip = within(quickFilters).getByRole('button', { name: /Critical\s*1/ });
    const openChip = within(quickFilters).getByRole('button', { name: /Open\s*2/ });
    const fixedChip = within(quickFilters).getByRole('button', { name: /Fixed\s*1/ });

    await user.click(criticalChip);
    expect(criticalChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 2, name: '1 of 3 issues' })).toBeInTheDocument();

    await user.click(openChip);
    expect(openChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 2, name: '2 of 3 issues' })).toBeInTheDocument();

    await user.click(fixedChip);
    expect(screen.getByRole('heading', { level: 2, name: '1 of 3 issues' })).toBeInTheDocument();

    await user.click(fixedChip);
    expect(screen.getByRole('heading', { level: 2, name: '3 issues' })).toBeInTheDocument();
  });

  it('shows the Locked line before any test has run, and no list', () => {
    render(<IssuesScreen locked issues={ISSUES} />);
    expect(screen.getByText('Run a test to unlock.')).toBeVisible();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('shows still rows while the issues load, and the reload line when they fail', async () => {
    const { rerender } = render(<IssuesScreen />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    const onReload = vi.fn();
    rerender(<IssuesScreen error="Can't reach the Civic Zero server." onReload={onReload} />);
    expect(screen.getByText("We couldn't load the issues. Reload the page to try again.")).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Reload the page' }));
    expect(onReload).toHaveBeenCalledOnce();
  });

  it('shows the overview counts and toggles More filters with an active-filter badge', async () => {
    const user = userEvent.setup();
    renderList();
    expect(screen.getByText('3 issues · 1 critical · 2 need your judgement')).toBeInTheDocument();
    const moreFilters = screen.getByRole('button', { name: /More filters/ });
    expect(moreFilters).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('combobox', { name: 'Filter by type' })).not.toBeInTheDocument();

    await user.click(moreFilters);
    expect(moreFilters).toHaveAttribute('aria-expanded', 'true');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by type' }), 'Confirmed by rules');
    expect(moreFilters).toHaveTextContent('More filters1');
    expect(moreFilters).toHaveAccessibleName(/1 filter on/);

    // Selecting a filter already shown by a quick chip doesn't show a badge on More filters.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by type' }), 'all');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by severity' }), 'Critical');
    expect(moreFilters).toHaveTextContent('More filters');
    expect(moreFilters).not.toHaveTextContent('More filters1');
  });
});
