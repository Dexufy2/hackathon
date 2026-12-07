import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandMark } from './BrandMark';

describe('BrandMark', () => {
  it('is hidden from screen readers unless it is given a name', () => {
    const { container } = render(<BrandMark />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('becomes an image with that name when labelled', () => {
    render(<BrandMark label="Civic Zero" />);
    expect(screen.getByRole('img', { name: 'Civic Zero' })).toBeInTheDocument();
  });

  it('draws the C and the zero, or only the C for the watermark', () => {
    const { container, rerender } = render(<BrandMark />);
    expect(container.querySelectorAll('path')).toHaveLength(2);
    rerender(<BrandMark part="ring" />);
    expect(container.querySelectorAll('path')).toHaveLength(1);
  });
});
