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

  it('is a pressable button when it can open the citizen', async () => {
    const onOpen = vi.fn();
    const user = userEvent.setup();
    render(<CitizenRow citizen={aminah} outcome="blocked" onOpen={onOpen} selected />);
    const row = screen.getByRole('button', { name: /Aminah binti Yusof/ });
    expect(row).toHaveAttribute('aria-pressed', 'true');
    expect(row).toHaveAccessibleName('Aminah binti Yusof H2 · 67 · Widowed · Sarawak Blocked');
    await user.click(row);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
