import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { BackToWorkspaceLink, OpenCheckName, WorkspaceNav } from './WorkspaceNav';

describe('WorkspaceNav', () => {
  it('marks Dashboard as current on the dashboard page', () => {
    render(
      <MemoryRouter>
        <WorkspaceNav current="dashboard" />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Workspace' });
    const dashboard = screen.getByRole('link', { name: 'Dashboard' });
    const newCheck = screen.getByRole('link', { name: 'New policy' });
    expect(nav).toHaveAttribute('data-surface', 'rail');
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Dashboard', 'New policy', 'All policies', 'How it works']);
    expect(screen.getByRole('link', { name: 'All policies' })).toHaveAttribute('href', '/policies');
    expect(dashboard).toHaveAttribute('href', '/');
    expect(dashboard).toHaveAttribute('aria-current', 'page');
    expect(newCheck).toHaveAttribute('href', '/new');
    expect(newCheck).not.toHaveAttribute('aria-current');
  });

  it('marks New policy as current on /new', () => {
    render(
      <MemoryRouter>
        <WorkspaceNav current="new" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'New policy' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
  });
});

describe('BackToWorkspaceLink', () => {
  it('links back to the Dashboard at /', () => {
    render(
      <MemoryRouter>
        <BackToWorkspaceLink />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Back to Workspace' })).toHaveAttribute('href', '/');
  });
});

describe('OpenCheckName', () => {
  it('renders the full policy check name under the caption', () => {
    render(<OpenCheckName name="Peninsular Malaysia Targeted Diesel Subsidy Policy (BUDI MADANI)" />);
    expect(screen.getByText('Open policy check')).toBeInTheDocument();
    expect(screen.getByText('Peninsular Malaysia Targeted Diesel Subsidy Policy (BUDI MADANI)')).toBeInTheDocument();
  });

  it('renders a quiet placeholder bar while the name is null', () => {
    const { container } = render(<OpenCheckName name={null} />);
    expect(screen.getByText('Open policy check')).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
  });
});
