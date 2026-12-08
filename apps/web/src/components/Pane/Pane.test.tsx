import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Pane } from './Pane';

describe('Pane', () => {
  it('renders header, naturally flowing body, and action bar by default', () => {
    render(
      <Pane aria-label="Who this affects" header={<h2>Who this affects</h2>} actions={<button type="button">Suggest a fix</button>}>
        <p>Bob</p>
      </Pane>,
    );
    const pane = screen.getByRole('region', { name: 'Who this affects' });
    expect(pane).not.toHaveClass('h-full', 'overflow-hidden');
    const body = screen.getByText('Bob').parentElement;
    expect(body).toHaveAttribute('data-slot', 'pane-body');
    expect(body).toHaveClass('relative');
    expect(body).not.toHaveClass('overflow-auto');
    expect(screen.getByRole('heading', { name: 'Who this affects' }).closest('[data-slot]')).toHaveAttribute('data-slot', 'pane-header');
    expect(screen.getByRole('button', { name: 'Suggest a fix' }).closest('[data-slot]')).toHaveAttribute('data-slot', 'pane-actions');
  });

  it('supports bounded scrolling when scrollable is enabled', () => {
    render(
      <Pane aria-label="Activity log" scrollable header={<h2>Activity</h2>}>
        <p>Log item</p>
      </Pane>,
    );
    const pane = screen.getByRole('region', { name: 'Activity log' });
    expect(pane).toHaveClass('min-h-0', 'overflow-hidden');
    const body = screen.getByText('Log item').parentElement;
    expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-auto');
  });

  it('draws no action bar without actions, and lets the screen replace the body padding', () => {
    render(
      <Pane header={<h2>Issues</h2>} bodyClassName="p-0">
        <p>Rows</p>
      </Pane>,
    );
    expect(document.querySelector('[data-slot="pane-actions"]')).toBeNull();
    const body = screen.getByText('Rows').parentElement;
    expect(body).toHaveClass('p-0');
    expect(body).not.toHaveClass('px-5');
    expect(body).not.toHaveAttribute('tabindex');
  });

  it('makes a body a labelled region the keyboard can focus, when asked', () => {
    render(
      <Pane header={<h2>Policy text</h2>} bodyLabel="Policy text, page 3">
        <p>Clause 10. A household earning RM3,900 or less may claim.</p>
      </Pane>,
    );
    const body = screen.getByRole('region', { name: 'Policy text, page 3' });
    expect(body).toHaveAttribute('data-slot', 'pane-body');
    expect(body).toHaveAttribute('tabindex', '0');
  });
});
