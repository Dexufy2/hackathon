import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { ListedIssue } from '@domain/issues';
import { IssuesScreen, type IssuesScreenProps } from './IssuesScreen';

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
function renderList(selectedId?: string, props: Partial<IssuesScreenProps> = {}) {
  return render(
    <MemoryRouter>
      <IssuesScreen issues={ISSUES} selectedId={selectedId} {...props} />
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
    // The fixed issue sits out of the list until the Fixed filter asks for it.
    const rows = within(screen.getByRole('list', { name: '2 open issues' })).getAllByRole('link');
    expect(rows).toHaveLength(2);
    expect(screen.queryByText('"Sarawakian" is not defined')).not.toBeInTheDocument();
    const first = rows[0]!;
    expect(within(first).getByText('Critical')).toBeInTheDocument();
    expect(within(first).getByText('CZ-001')).toBeInTheDocument();
    expect(within(first).getByText('New')).toBeInTheDocument();
    expect(within(first).getByText('No way to acknowledge without the app')).toBeInTheDocument();
    expect(within(first).getByText('Clause 10')).toBeInTheDocument();
    expect(within(first).getByText('Affects 12 test citizens')).toBeInTheDocument();
    expect(within(first).queryByText('Confirmed by rules')).not.toBeInTheDocument();
    expect(within(rows[1]!).getByText('Affects 1 test citizen')).toBeInTheDocument();
    expect(within(rows[1]!).getByText('Needs your judgement')).toBeInTheDocument();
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
  });

  it('narrows the list by type and severity, says when nothing matches, and clears the filters but keeps the view', async () => {
    const user = userEvent.setup();
    renderList();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by type' }), 'Needs your judgement');
    expect(screen.getByRole('heading', { level: 2, name: '1 of 2 open issues' })).toBeInTheDocument();
    expect(screen.queryByText('No way to acknowledge without the app')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by severity' }), 'Critical');
    expect(screen.getByText('No issues match these filters. Press Clear filters to see all 2 open issues.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('heading', { level: 2, name: '2 open issues' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Filter by severity' })).toHaveFocus();
    expect(screen.getByRole('button', { name: /^Open/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers Open, Fixed and All as the quick views, with counts that add up', async () => {
    const user = userEvent.setup();
    renderList();
    const views = screen.getByRole('group', { name: 'Show issues' });
    expect(within(views).getAllByRole('button')).toHaveLength(3);
    const openChip = within(views).getByRole('button', { name: /^Open\s*2$/ });
    const fixedChip = within(views).getByRole('button', { name: /^Fixed\s*1$/ });
    const allChip = within(views).getByRole('button', { name: /^All\s*3$/ });
    expect(openChip).toHaveAttribute('aria-pressed', 'true');

    await user.click(fixedChip);
    expect(fixedChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 2, name: '1 fixed issue' })).toBeInTheDocument();
    expect(screen.getByText('"Sarawakian" is not defined')).toBeInTheDocument();
    expect(screen.queryByText('No way to acknowledge without the app')).not.toBeInTheDocument();

    await user.click(allChip);
    expect(screen.getByRole('heading', { level: 2, name: '3 issues' })).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('opens the first issue the new view shows when the open one leaves the list', async () => {
    const user = userEvent.setup();
    const onOpenIssue = vi.fn();
    renderList('CZ-002', { onOpenIssue });
    await user.click(screen.getByRole('button', { name: /^All/ }));
    expect(onOpenIssue).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /^Fixed/ }));
    expect(onOpenIssue).toHaveBeenCalledWith('CZ-003');
  });

  it('hides the open issue, without unmounting it, while the filters leave nothing to open', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <IssuesScreen issues={ISSUES} selectedId="CZ-001">
          <p>The open issue</p>
        </IssuesScreen>
      </MemoryRouter>,
    );
    expect(screen.getByText('The open issue')).toBeVisible();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by severity' }), 'Low');
    expect(screen.getByText('The open issue')).not.toBeVisible();
  });

  it('keeps the batch fix in the pinned bar before the fix round, and the round’s outcome after it', async () => {
    const user = userEvent.setup();
    const onFix = vi.fn();
    const { unmount } = renderList(undefined, { onFix });
    const batch = screen.getByRole('region', { name: 'Decide what to fix' });
    await user.click(within(batch).getByRole('button', { name: 'Fix all open issues (2)' }));
    expect(onFix).toHaveBeenCalledWith(['CZ-001', 'CZ-002']);
    unmount();

    const onOpenResults = vi.fn();
    const onOpenReport = vi.fn();
    renderList(undefined, { onFix, fixRound: { version: 3, onOpenResults, onOpenReport } });
    expect(screen.queryByRole('region', { name: 'Decide what to fix' })).not.toBeInTheDocument();
    const round = screen.getByRole('region', { name: 'Fix round done. Version 3 has been retested.' });
    expect(within(round).getByText(/^Issues fixed: 1\. Issues still open: 2\. The batch fix runs once per check\./)).toBeInTheDocument();
    const [report, results] = within(round).getAllByRole('button');
    expect(report).toHaveAccessibleName('Go to Report');
    expect(results).toHaveAccessibleName('Go to Results');
    await user.click(results!);
    expect(onOpenResults).toHaveBeenCalledOnce();
    await user.click(report!);
    expect(onOpenReport).toHaveBeenCalledOnce();
  });

  it('shows the Locked line before any test has run, with its way on, and no list', () => {
    render(<IssuesScreen locked issues={ISSUES} unlockAction={<button type="button">Go to Test</button>} />);
    expect(screen.getByText('Run a test to unlock.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Go to Test' })).toBeVisible();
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

  it('shows the severity and type filters at once, with no status filter beside the views and no More filters fold', () => {
    renderList();
    expect(screen.queryByRole('button', { name: /More filters/ })).not.toBeInTheDocument();
    for (const name of ['Filter by severity', 'Filter by type']) {
      expect(screen.getByRole('combobox', { name })).toBeVisible();
    }
    expect(screen.queryByRole('combobox', { name: 'Filter by status' })).not.toBeInTheDocument();
  });
});
