import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppShell, type AppShellProps } from './AppShell';

/** Renders the shell with a project open, version 2 confirmed and USD 0.35 of USD 10.00 spent, changed by the given props. */
function renderShell(changes: Partial<AppShellProps> = {}) {
  const props: AppShellProps = {
    projectName: 'SKAS 2026', title: 'Issues', status: 'SKAS 2026', policy: { number: 2, confirmed: true },
    spend: { spentUsd: 0.35, limitUsd: 10 }, rail: <nav aria-label="Steps" />, ...changes,
  };
  return render(<MemoryRouter><AppShell {...props}><p>Screen body</p></AppShell></MemoryRouter>);
}

describe('AppShell', () => {
  it('shows the screen title as the page heading, with its status line', () => {
    renderShell();
    expect(screen.getByRole('heading', { level: 1, name: 'Issues' })).toBeInTheDocument();
    expect(screen.getAllByText('SKAS 2026')).toHaveLength(2);
    expect(screen.getByRole('main')).toHaveTextContent('Screen body');
  });

  it('names the policy version and the spend so far in the top bar', () => {
    renderShell();
    expect(screen.getByText(/Policy version/)).toHaveTextContent('Policy version 2');
    expect(screen.getByText(/Spent so far/).closest('p')).toHaveTextContent('Spent so far USD 0.35 of USD 10.00');
    expect(screen.queryByText(/This run/)).not.toBeInTheDocument();
  });

  it("shows the current job's cost beside the spend, under the screen's own label when it gives one", () => {
    const { rerender } = renderShell({ runCost: { usd: 0.12 } });
    expect(screen.getByText(/This run/)).toHaveTextContent('This run USD 0.12');
    const props: AppShellProps = {
      projectName: 'SKAS 2026', title: 'Retest', policy: null, spend: null, rail: null, runCost: { usd: 0.03, label: 'This retest' },
    };
    rerender(<MemoryRouter><AppShell {...props} /></MemoryRouter>);
    expect(screen.getByText(/This retest/)).toHaveTextContent('This retest USD 0.03');
  });

  it('says when the newest version is not confirmed yet', () => {
    renderShell({ policy: { number: 1, confirmed: false } });
    expect(screen.getByText(/Policy version/)).toHaveTextContent('Policy version 1, not confirmed');
  });

  it('says there is no policy yet, and that the spend is not known when it could not be read', () => {
    renderShell({ policy: null, spend: null });
    expect(screen.getByText('No policy yet')).toBeInTheDocument();
    expect(screen.getByText('Spent so far: not known')).toBeInTheDocument();
  });

  it('puts the rail on the blue rail surface with the app name linking home and no sub-line when projectName is null', () => {
    renderShell({ projectName: null });
    expect(screen.getByRole('link', { name: 'Civic Zero' })).toHaveAttribute('href', '/');
    expect(screen.queryByText('No policy check open')).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Steps' }).closest('[data-surface="rail"]')).not.toBeNull();
  });

  it('omits the policy pill when policy is undefined', () => {
    renderShell({ policy: undefined });
    expect(screen.queryByText(/Policy version/)).not.toBeInTheDocument();
    expect(screen.queryByText('No policy yet')).not.toBeInTheDocument();
  });

  it('shows the signed-in account with a sign-out button', () => {
    const onSignOut = vi.fn();
    renderShell({ account: { email: 'officer@example.gov.my', onSignOut } });
    expect(screen.getByText('officer@example.gov.my')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it('shows no account card or sign-out when there is no account', () => {
    renderShell();
    expect(screen.queryByText('Signed in')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  it('places the screen with a short line above the title when given one', () => {
    renderShell({ eyebrow: 'Step 4 of 7' });
    expect(screen.getByText('Step 4 of 7')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Issues' })).toBeInTheDocument();
  });
});
