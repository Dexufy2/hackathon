import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ActionBar, ActionBarActions, ActionBarLead } from './ActionBar';

describe('ActionBar', () => {
  it('is a pinned, unprinted region named "Next step" unless named otherwise', () => {
    const { rerender } = render(<ActionBar><button type="button">Go</button></ActionBar>);
    const bar = screen.getByRole('region', { name: 'Next step' });
    expect(bar).toHaveClass('sticky', 'bottom-0', 'print:hidden');
    rerender(<ActionBar aria-label="Confirm the reading"><button type="button">Go</button></ActionBar>);
    expect(screen.getByRole('region', { name: 'Confirm the reading' })).toBeInTheDocument();
  });

  it('puts the lead on the left and the actions, primary last, on the right', () => {
    render(
      <ActionBar>
        <ActionBarLead>7 open issues</ActionBarLead>
        <ActionBarActions>
          <button type="button">Back to Issues</button>
          <button type="button">Go to Refine</button>
        </ActionBarActions>
      </ActionBar>,
    );
    const bar = screen.getByRole('region', { name: 'Next step' });
    expect(within(bar).getByText('7 open issues')).toHaveClass('min-w-0');
    const buttons = within(bar).getAllByRole('button');
    expect(buttons.at(-1)).toHaveTextContent('Go to Refine');
    expect(buttons[0]?.parentElement).toHaveClass('ml-auto', 'justify-end');
  });
});
