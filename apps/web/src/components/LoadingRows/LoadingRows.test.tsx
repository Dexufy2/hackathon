import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoadingRows } from './LoadingRows';

describe('LoadingRows', () => {
  it('draws three still grey rows and says Loading to screen readers', () => {
    render(<LoadingRows />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading');
    expect(status.querySelectorAll('[data-slot="loading-row"]')).toHaveLength(3);
    expect(status.innerHTML).not.toMatch(/animate-/);
  });

  it('draws as many rows as asked', () => {
    render(<LoadingRows rows={5} />);
    expect(screen.getByRole('status').querySelectorAll('[data-slot="loading-row"]')).toHaveLength(5);
  });
});
