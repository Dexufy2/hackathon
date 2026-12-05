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
    expect(screen.getByRole('alert')).toHaveTextContent('This change removes 1 household that could claim before.');
    const banner = screen.getByText('Siti can no longer claim.').closest('[data-tone]');
    expect(banner?.querySelector('[data-sign="warning"]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('announces a blocked notice with a stop sign, and shows its actions', () => {
    render(<Banner tone="blocked" title="Your AWS sign-in has expired." actions={<button type="button">Resume</button>} />);
    const banner = screen.getByRole('alert').closest('[data-tone]');
    expect(banner?.querySelector('[data-sign="blocked"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
  });

  it('announces only its title line, so its detail and buttons stay outside the live region', () => {
    render(
      <Banner tone="warning" title="This change removes 1 household that could claim before." actions={<button type="button">Show all</button>}>
        <button type="button">This is intended</button>
      </Banner>,
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('This change removes 1 household that could claim before.');
    expect(alert).not.toContainElement(screen.getByRole('button', { name: 'This is intended' }));
    expect(alert).not.toContainElement(screen.getByRole('button', { name: 'Show all' }));
  });

  it('keeps an info notice quiet: a circle sign and no alert', () => {
    render(<Banner tone="info" title="Retests make no AI calls." />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Retests make no AI calls.').closest('[data-tone]')?.querySelector('[data-sign="info"]')).toBeInTheDocument();
  });
});
