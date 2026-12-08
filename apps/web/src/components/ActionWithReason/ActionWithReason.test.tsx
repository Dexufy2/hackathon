import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ActionWithReason } from './ActionWithReason';

describe('ActionWithReason', () => {
  it('is disabled with its reason shown beside it and named as its description', () => {
    render(<ActionWithReason label="Confirm this reading" onClick={() => {}} disabledReason="Answer every question first." />);
    const button = screen.getByRole('button', { name: 'Confirm this reading' });
    const reason = screen.getByText('Answer every question first.');
    expect(button).toBeDisabled();
    expect(reason).toBeVisible();
    expect(button).toHaveAttribute('aria-describedby', reason.id);
    expect(button).toHaveAccessibleDescription('Answer every question first.');
  });

  it('runs its action when there is no reason to hold it back', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<ActionWithReason label="Start testing" onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'Start testing' });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-describedby');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('ignores presses while busy without losing focus', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<ActionWithReason label="Start testing" onClick={onClick} busy />);
    const button = screen.getByRole('button', { name: 'Start testing' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAttribute('aria-busy', 'true');
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toHaveFocus();
  });

  it('shows a decorative trailing icon without changing the accessible name', () => {
    render(<ActionWithReason label="Start simulation" onClick={vi.fn()} trailingIcon={<svg aria-hidden="true" data-testid="arrow" />} />);
    const button = screen.getByRole('button', { name: 'Start simulation' });
    expect(button).toContainElement(screen.getByTestId('arrow'));
  });
});
