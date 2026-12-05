import { act, render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { StateCode } from '@civic/core';
import { PlacePicker } from './PlacePicker';

// The brief's test reads spy.mock.lastCall[0] directly, so the spy is typed as always having a last call.
type ChangeSpy = Mock<(next: StateCode[]) => void> & { mock: { lastCall: [StateCode[]] } };

let spy: ChangeSpy;
let user: UserEvent;

beforeEach(() => {
  spy = vi.fn() as ChangeSpy;
  user = userEvent.setup();
});

describe('PlacePicker', () => {
  it('West selects the 13 peninsula places and the count updates', async () => {
    render(<PlacePicker selected={[]} onChange={spy} />);
    await user.click(screen.getByRole('button', { name: 'West' }));
    expect(spy).toHaveBeenLastCalledWith(expect.arrayContaining(['PLS', 'JHR', 'KUL', 'PJY']));
    expect(spy.mock.lastCall[0]).toHaveLength(13);
  });

  it('draws all 16 places as toggles, each selectable on its own', async () => {
    render(<PlacePicker selected={['SGR']} onChange={spy} />);
    const map = screen.getByRole('group', { name: 'Places in Malaysia' });
    expect(within(map).getAllByRole('button')).toHaveLength(16);
    // Each tile is named by what it shows, its code and its name, so a voice command can use either.
    expect(screen.getByRole('button', { name: 'SWK Sarawak' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Selangor/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Sarawak/ })).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: /Sarawak/ }));
    expect(spy).toHaveBeenLastCalledWith(['SGR', 'SWK']);
    await user.click(screen.getByRole('button', { name: /Selangor/ }));
    expect(spy).toHaveBeenLastCalledWith([]);
  });

  it('East picks the three Borneo places, Whole Malaysia all 16, and Clear none', async () => {
    render(<PlacePicker selected={['SGR']} onChange={spy} />);
    await user.click(screen.getByRole('button', { name: 'East' }));
    expect([...spy.mock.lastCall[0]].sort()).toEqual(['LBN', 'SBH', 'SWK']);
    await user.click(screen.getByRole('button', { name: 'Whole Malaysia' }));
    expect(spy.mock.lastCall[0]).toHaveLength(16);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(spy).toHaveBeenLastCalledWith([]);
  });

  it('counts the chosen places in plain words, and says what to do when none are chosen', () => {
    const { rerender } = render(<PlacePicker selected={['SGR', 'KUL', 'SWK']} onChange={spy} />);
    expect(screen.getByText('3 places selected. Citizens: decided automatically.')).toBeInTheDocument();
    rerender(<PlacePicker selected={['SWK']} onChange={spy} />);
    expect(screen.getByText('1 place selected. Citizens: decided automatically.')).toBeInTheDocument();
    rerender(<PlacePicker selected={[]} onChange={spy} />);
    expect(screen.getByText('No places selected. Choose places on the map, or press Whole Malaysia.')).toBeInTheDocument();
  });

  it('names the place the officer points at, keyboard-focuses or clicks, so its figures can show', async () => {
    const onFocusPlace = vi.fn();
    render(<PlacePicker selected={[]} onChange={spy} onFocusPlace={onFocusPlace} />);
    await user.hover(screen.getByRole('button', { name: /Sabah/ }));
    expect(onFocusPlace).toHaveBeenLastCalledWith('SBH');
    act(() => screen.getByRole('button', { name: /Labuan/ }).focus());
    expect(onFocusPlace).toHaveBeenLastCalledWith('LBN');
    await user.click(screen.getByRole('button', { name: /Johor/ }));
    expect(onFocusPlace).toHaveBeenLastCalledWith('JHR');
  });
});
