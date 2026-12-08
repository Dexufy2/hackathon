import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { ListedIssue } from '@domain/issues';
import { batchAction, initialSelection, openCounts } from './batchSelection';
import { IssuesScreen } from './IssuesScreen';

// Step 4's batch remediation: the open counts, the critical issues selected from the start, the primary button that
// adapts to the selection, and the checkboxes that let the officer fix a custom subset without opening every issue.

function listed(overrides: Partial<ListedIssue> & Pick<ListedIssue, 'id'>): ListedIssue {
  return {
    key: `10:${overrides.id}`, kind: 'no_route', severity: 'critical', type: 'confirmed', title: `Issue ${overrides.id}`,
    clauseId: '10', witnessIds: ['H2'], firstSeenVersion: 1, status: 'open', history: [{ version: 1, status: 'new' }],
    ...overrides,
  };
}

const ISSUES: ListedIssue[] = [
  listed({ id: 'CZ-001' }),
  listed({ id: 'CZ-002', clauseId: '9' }),
  listed({ id: 'CZ-003', severity: 'medium', clauseId: '12' }),
  listed({ id: 'CZ-004', severity: 'low', clauseId: '2', status: 'fixed' }),
];

function renderScreen(onFix = vi.fn(), preselect?: string[]) {
  render(
    <MemoryRouter>
      <IssuesScreen issues={ISSUES} onFix={onFix} preselect={preselect} />
    </MemoryRouter>,
  );
  return onFix;
}

describe('batchSelection', () => {
  it('counts only open issues, by severity', () => {
    expect(openCounts(ISSUES)).toEqual({ open: 3, bySeverity: { critical: 2, medium: 1, low: 0 } });
  });

  it('starts with every open critical issue selected, or the still-open ones asked for', () => {
    expect([...initialSelection(ISSUES)]).toEqual(['CZ-001', 'CZ-002']);
    expect([...initialSelection(ISSUES, ['CZ-003', 'CZ-004'])]).toEqual(['CZ-003']);
  });

  it('names the primary button for the selection and offers every open issue beside it', () => {
    expect(batchAction(ISSUES, new Set(['CZ-001', 'CZ-002']))).toEqual({
      primary: { label: 'Fix all critical issues (2)', issueIds: ['CZ-001', 'CZ-002'] },
      allOpen: { label: 'Fix all open issues (3)', issueIds: ['CZ-001', 'CZ-002', 'CZ-003'] },
    });
    expect(batchAction(ISSUES, new Set(['CZ-003'])).primary).toEqual({ label: 'Fix selected issues (1)', issueIds: ['CZ-003'] });
    expect(batchAction(ISSUES, new Set(['CZ-001', 'CZ-002', 'CZ-003']))).toEqual({
      primary: { label: 'Fix selected issues (3)', issueIds: ['CZ-001', 'CZ-002', 'CZ-003'] }, allOpen: null,
    });
    expect(batchAction(ISSUES, new Set()).primary?.label).toBe('Fix all open issues (3)');
    expect(batchAction([ISSUES[3]!], new Set())).toEqual({ primary: null, allOpen: null });
  });
});

describe('IssuesScreen batch fix', () => {
  it('shows truthful open counts in tabular figures and the two fix buttons with the AI note', () => {
    renderScreen();
    const panel = screen.getByRole('region', { name: 'Decide what to fix' });
    const counts = panel.querySelector('dl')!;
    expect(counts).toHaveAccessibleName('Open issues by severity');
    expect([...counts.querySelectorAll('dd')].map((dd) => dd.textContent)).toEqual(['3', '2', '1', '0']);
    expect(counts.querySelector('dd')).toHaveClass('tabular-nums');
    expect(within(panel).getByRole('button', { name: 'Fix all critical issues (2)' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Fix all open issues (3)' })).toBeInTheDocument();
    expect(within(panel).getByText('AI will propose amendments for your review. Your policy will not change yet.')).toBeInTheDocument();
    expect(within(panel).getByText('Uses AI · adds to Spent so far (USD).')).toBeInTheDocument();
  });

  it('sends the critical issues with one press, without opening any issue first', async () => {
    const onFix = renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Fix all critical issues (2)' }));
    expect(onFix).toHaveBeenCalledWith(['CZ-001', 'CZ-002']);
  });

  it('adapts to a custom subset ticked in the list, and still offers every open issue', async () => {
    const onFix = renderScreen();
    expect(screen.getByRole('checkbox', { name: 'Include CZ-001 in the fix' })).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'Include CZ-004 in the fix' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Include CZ-002 in the fix' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Include CZ-003 in the fix' }));
    expect(screen.getByText('2 issues of 3 open selected')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fix selected issues (2)' }));
    expect(onFix).toHaveBeenLastCalledWith(['CZ-001', 'CZ-003']);
    await userEvent.click(screen.getByRole('button', { name: 'Fix all open issues (3)' }));
    expect(onFix).toHaveBeenLastCalledWith(['CZ-001', 'CZ-002', 'CZ-003']);
  });

  it('starts with the issues Results left open, and can clear or reselect the critical ones', async () => {
    renderScreen(vi.fn(), ['CZ-003']);
    expect(screen.getByRole('button', { name: 'Fix selected issues (1)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.getByRole('button', { name: 'Fix all open issues (3)' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Select critical' }));
    expect(screen.getByRole('button', { name: 'Fix all critical issues (2)' })).toBeInTheDocument();
  });

  it('leaves the panel out when the screen has no fix handler', () => {
    render(<MemoryRouter><IssuesScreen issues={ISSUES} /></MemoryRouter>);
    expect(screen.queryByRole('region', { name: 'Decide what to fix' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
