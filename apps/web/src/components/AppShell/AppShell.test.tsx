import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppShell, type AppShellProps } from './AppShell';

/** Renders the shell with a project open, with version 2 confirmed, changed by the given props. */
function renderShell(changes: Partial<AppShellProps> = {}) {
  const props: AppShellProps = {
    projectName: 'SKAS 2026', title: 'Issues', status: 'SKAS 2026', policy: { number: 2, confirmed: true },
    rail: <nav aria-label="Steps" />, ...changes,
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

  it('names the policy version in the top bar', () => {
    renderShell();
    expect(screen.getByText(/Latest version/)).toHaveTextContent('Latest version 2');
    expect(screen.getByText(/Latest version/)).toHaveAttribute('title', expect.stringMatching(/earlier version names it/));
    expect(screen.getByRole('banner')).not.toHaveTextContent(/Spent so far|USD/);
    expect(screen.queryByText(/This run/)).not.toBeInTheDocument();
  });

  it('says when the newest version is not confirmed yet', () => {
    renderShell({ policy: { number: 1, confirmed: false } });
    expect(screen.getByText(/Latest version/)).toHaveTextContent('Latest version 1, not confirmed');
  });

  it('says there is no policy yet', () => {
    renderShell({ policy: null });
    expect(screen.getByText('No policy yet')).toBeInTheDocument();
  });

  it('puts the rail on the blue rail surface with the app name linking home and no sub-line when projectName is null', () => {
    renderShell({ projectName: null });
    expect(screen.getByRole('link', { name: 'Civic Zero' })).toHaveAttribute('href', '/');
    expect(screen.queryByText('No policy check open')).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Steps' }).closest('[data-surface="rail"]')).not.toBeNull();
  });

  it('omits the policy pill when policy is undefined', () => {
    renderShell({ policy: undefined });
    expect(screen.queryByText(/Latest version/)).not.toBeInTheDocument();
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

  it('carries the AI review notice in the rail and under the screen, as plain text', () => {
    renderShell({ account: { email: 'officer@example.gov.my', onSignOut: vi.fn() } });
    const notices = screen.getAllByText(/Estimates for an officer to check before use\./);
    expect(notices).toHaveLength(2);
    expect(notices[0]!.closest('[data-surface="rail"]')).not.toBeNull();
    expect(notices[1]!.closest('main')).not.toBeNull();
    for (const notice of notices) {
      expect(notice).toHaveTextContent(/^AI-assisted\./);
      expect(notice).not.toHaveAttribute('role');
      expect(notice).not.toHaveAttribute('aria-live');
    }
  });

  it('carries the AI review notice in the rail with no account card', () => {
    renderShell();
    const railNotice = screen.getAllByText(/Estimates for an officer/).find((el) => el.closest('[data-surface="rail"]'));
    expect(railNotice).toBeDefined();
  });

  it('places the screen with a short line above the title when given one', () => {
    renderShell({ eyebrow: 'Step 4 of 7' });
    expect(screen.getByText('Step 4 of 7')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Issues' })).toBeInTheDocument();
  });
});
