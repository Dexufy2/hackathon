import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LoadingRows } from './LoadingRows';

describe('LoadingRows', () => {
  it('draws three shimmer placeholder rows and says Loading to screen readers', () => {
    render(<LoadingRows />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading');
    const rows = status.querySelectorAll('[data-slot="loading-row"]');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveClass('civic-shimmer');
  });

  it('draws as many rows as asked', () => {
    render(<LoadingRows rows={5} />);
    expect(screen.getByRole('status').querySelectorAll('[data-slot="loading-row"]')).toHaveLength(5);
  });
});
