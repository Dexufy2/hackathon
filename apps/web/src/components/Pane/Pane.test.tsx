import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Pane } from './Pane';

describe('Pane', () => {
  it('pins its header and action bar around one scrolling body that fills the grid cell', () => {
    render(
      <Pane aria-label="Who this affects" header={<h2>Who this affects</h2>} actions={<button type="button">Suggest a fix</button>}>
        <p>Bob</p>
      </Pane>,
    );
    const pane = screen.getByRole('region', { name: 'Who this affects' });
    expect(pane).toHaveClass('h-full', 'min-h-0', 'overflow-hidden');
    const body = screen.getByText('Bob').parentElement;
    expect(body).toHaveAttribute('data-slot', 'pane-body');
    expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-auto');
    expect(screen.getByRole('heading', { name: 'Who this affects' }).closest('[data-slot]')).toHaveAttribute('data-slot', 'pane-header');
    expect(screen.getByRole('button', { name: 'Suggest a fix' }).closest('[data-slot]')).toHaveAttribute('data-slot', 'pane-actions');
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
    expect(body).not.toHaveClass('px-4');
  });
});
