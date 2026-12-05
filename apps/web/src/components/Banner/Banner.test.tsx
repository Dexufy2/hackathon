import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Banner } from './Banner';

describe('Banner', () => {
  it('announces a warning with a diamond sign', () => {
    render(
      <Banner tone="warning" title="This change removes 1 household that could claim before.">
        <p>Siti can no longer claim.</p>
      </Banner>,
    );
    const banner = screen.getByRole('alert');
    expect(banner).toHaveTextContent('This change removes 1 household that could claim before.');
    expect(banner).toHaveTextContent('Siti can no longer claim.');
    expect(banner.querySelector('[data-sign="warning"]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('announces a blocked notice with a stop sign, and shows its actions', () => {
    render(<Banner tone="blocked" title="Your AWS sign-in has expired." actions={<button type="button">Resume</button>} />);
    const banner = screen.getByRole('alert');
    expect(banner.querySelector('[data-sign="blocked"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  });

  it('keeps an info notice quiet: a circle sign and no alert', () => {
    render(<Banner tone="info" title="Retests make no AI calls." />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Retests make no AI calls.').closest('[data-tone]')?.querySelector('[data-sign="info"]')).toBeInTheDocument();
  });
});
