import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Citizen } from '@civic/core';
import { CitizenRow } from './CitizenRow';

const aminah: Citizen = {
  id: 'H2',
  name: 'Aminah binti Yusof',
  story: '',
  origin: 'pairwise',
  round: 1,
  createdInVersion: 1,
  facts: [
    { key: 'age', value: 67, source: 'assumed' },
    { key: 'householdType', value: 'widowed', source: 'assumed' },
    { key: 'state', value: 'SWK', source: 'data' },
  ],
};

describe('CitizenRow', () => {
  it('shows the name, ID, age, household and place in plain words, with the outcome tag', () => {
    render(<CitizenRow citizen={aminah} outcome="blocked" />);
    expect(screen.getByText('Aminah binti Yusof')).toBeInTheDocument();
    const home = screen.getByText(/Widowed/);
    expect(home).toHaveTextContent('H2 · 67 · Widowed · Sarawak');
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('leaves out facts that are unknown or missing', () => {
    const sparse: Citizen = { ...aminah, facts: [{ key: 'age', value: 'unknown', source: 'unknown' }] };
    render(<CitizenRow citizen={sparse} outcome="unknown" />);
    expect(screen.getByText('H2')).toBeInTheDocument();
    expect(screen.queryByText(/Widowed|Sarawak/)).not.toBeInTheDocument();
  });

  it('is a button when it can open the citizen, and marks the open one as current', async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<CitizenRow citizen={aminah} outcome="blocked" onOpen={onOpen} selected />);
    const row = screen.getByRole('button', { name: /Aminah binti Yusof/ });
    expect(row).toHaveAttribute('aria-current', 'true');
    expect(row).not.toHaveAttribute('aria-pressed');
    expect(row).toHaveAccessibleName('Aminah binti Yusof H2 · 67 · Widowed · Sarawak Blocked');
    await user.click(row);
    expect(onOpen).toHaveBeenCalledTimes(1);
    rerender(<CitizenRow citizen={aminah} outcome="blocked" onOpen={onOpen} />);
    expect(screen.getByRole('button', { name: /Aminah binti Yusof/ })).not.toHaveAttribute('aria-current');
  });

  it('shows before and after with an arrow that is also said in words', () => {
    render(<CitizenRow citizen={aminah} previous="blocked" outcome="route_open" onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: /Aminah binti Yusof/ })).toHaveAccessibleName(
      'Aminah binti Yusof H2 · 67 · Widowed · Sarawak Blocked changed to Can claim',
    );
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.getByText('Can claim')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="outcome-arrow"]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('puts its own buttons beside the row, never inside the button that opens the citizen', async () => {
    const onOpen = vi.fn();
    const intended = vi.fn();
    const user = userEvent.setup();
    render(
      <CitizenRow
        citizen={aminah}
        previous="route_open"
        outcome="blocked"
        onOpen={onOpen}
        actions={<button type="button" onClick={intended}>This is intended</button>}
      />,
    );
    const open = screen.getByRole('button', { name: /Aminah binti Yusof/ });
    const action = screen.getByRole('button', { name: 'This is intended' });
    expect(open).not.toContainElement(action);
    await user.click(action);
    expect(intended).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
