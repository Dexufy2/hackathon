import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { ListedIssue } from '@domain/issues';
import { fixAllAction, openCounts } from './batchSelection';
import { IssuesScreen } from './IssuesScreen';

// Step 4's batch remediation: the open counts and one "Fix all open issues (N)" button that sends every open issue,
// with no checkboxes and no critical-only button.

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

function renderScreen(onFix = vi.fn()) {
  render(
    <MemoryRouter>
      <IssuesScreen issues={ISSUES} onFix={onFix} />
    </MemoryRouter>,
  );
  return onFix;
}

describe('batchSelection', () => {
  it('counts only open issues, by severity', () => {
    expect(openCounts(ISSUES)).toEqual({ open: 3, bySeverity: { critical: 2, medium: 1, low: 0 } });
  });

  it('sends every open issue with one button, and offers none when nothing is open', () => {
    expect(fixAllAction(ISSUES)).toEqual({ label: 'Fix all open issues (3)', issueIds: ['CZ-001', 'CZ-002', 'CZ-003'] });
    expect(fixAllAction([ISSUES[3]!])).toBeNull();
  });
});

describe('IssuesScreen batch fix', () => {
  it('shows truthful open counts and one fix button with the AI note, and no critical button or checkboxes', () => {
    renderScreen();
    const panel = screen.getByRole('region', { name: 'Decide what to fix' });
    const counts = panel.querySelector('dl')!;
    expect(counts).toHaveAccessibleName('Open issues by severity');
    expect([...counts.querySelectorAll('dd')].map((dd) => dd.textContent)).toEqual(['3', '2', '1', '0']);
    expect(counts.querySelector('dd')).toHaveClass('tabular-nums');
    expect(within(panel).getAllByRole('button').map((button) => button.textContent)).toEqual(['Fix all open issues (3)']);
    expect(within(panel).getByText('Uses AI.')).toBeInTheDocument();
    expect(screen.queryByText('Select critical')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('sends every open issue with one press, without opening any issue first', async () => {
    const onFix = renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Fix all open issues (3)' }));
    expect(onFix).toHaveBeenCalledWith(['CZ-001', 'CZ-002', 'CZ-003']);
  });

  it('leaves the panel out when the screen has no fix handler', () => {
    render(<MemoryRouter><IssuesScreen issues={ISSUES} /></MemoryRouter>);
    expect(screen.queryByRole('region', { name: 'Decide what to fix' })).not.toBeInTheDocument();
  });
});
