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
    expect(body).not.toHaveAttribute('tabindex');
  });

  it('positions its scrolling body so absolutely positioned screen-reader text stays inside the panel', () => {
    render(
      <Pane header={<h2>Your tests</h2>}>
        <p>Row</p>
      </Pane>,
    );
    const body = screen.getByText('Row').parentElement;
    expect(body).toHaveAttribute('data-slot', 'pane-body');
    expect(body).toHaveClass('relative', 'overflow-auto');
  });

  it('makes a text-only body a labelled region the keyboard can scroll, when asked', () => {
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
