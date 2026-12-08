import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { StateCode } from '@civic/core';
import { PlacePicker } from './PlacePicker';
import type { PolicyScope } from './policyScope';

type ChangeSpy = Mock<(next: StateCode[]) => void> & { mock: { lastCall: [StateCode[]] } };

const SARAWAK_ONLY: PolicyScope = { kind: 'regional', places: ['SWK'], evidence: [{ clauseId: '2', excerpt: 'Recipients must live in Sarawak.' }] };

let spy: ChangeSpy;
let user: UserEvent;

beforeEach(() => {
  spy = vi.fn() as ChangeSpy;
  user = userEvent.setup();
});

/** The map's group of place toggles. */
const map = () => screen.getByRole('group', { name: 'Map of Malaysia' });

describe('PlacePicker', () => {
  it('draws the 13 larger places as map toggles and the 3 federal territories as callouts, named in full', () => {
    const { container } = render(<PlacePicker selected={['SGR']} onChange={spy} scope={null} />);
    expect(within(map()).getAllByRole('button')).toHaveLength(13);
    expect(within(map()).getByRole('button', { name: 'Selangor' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(map()).getByRole('button', { name: 'Sarawak' })).toHaveAttribute('aria-pressed', 'false');
    const territories = screen.getByRole('group', { name: 'Federal territories' });
    expect(within(territories).getAllByRole('button').map((button) => button.textContent)).toEqual(['Kuala Lumpur', 'Putrajaya', 'Labuan']);
    // No three-letter codes are shown anywhere.
    expect(container).not.toHaveTextContent(/\b(?:SGR|SWK|KUL|PLS|KDH)\b/);
    expect(container.querySelectorAll('path[data-place]')).toHaveLength(16);
  });

  it('toggles a place by click, Enter or Space on the map, and by its callout', async () => {
    render(<PlacePicker selected={['SGR']} onChange={spy} scope={null} />);
    await user.click(within(map()).getByRole('button', { name: 'Sarawak' }));
    expect(spy).toHaveBeenLastCalledWith(['SGR', 'SWK']);
    const selangor = within(map()).getByRole('button', { name: 'Selangor' });
    act(() => selangor.focus());
    await user.keyboard('{Enter}');
    expect(spy).toHaveBeenLastCalledWith([]);
    fireEvent.keyDown(within(map()).getByRole('button', { name: 'Johor' }), { key: ' ' });
    expect(spy).toHaveBeenLastCalledWith(['SGR', 'JHR']);
    await user.click(screen.getByRole('button', { name: 'Putrajaya' }));
    expect(spy).toHaveBeenLastCalledWith(['SGR', 'PJY']);
  });

  it('names the place pointed at or focused in a tooltip, with whether it is chosen', async () => {
    const { container } = render(<PlacePicker selected={['SBH']} onChange={spy} scope={null} />);
    await user.hover(within(map()).getByRole('button', { name: 'Sabah' }));
    const tooltip = container.querySelector('[data-tooltip="SBH"]');
    expect(tooltip).toHaveTextContent('Sabah');
    expect(tooltip).toHaveTextContent('Selected');
    act(() => screen.getByRole('button', { name: 'Labuan' }).focus());
    expect(container.querySelector('[data-tooltip="LBN"]')).toHaveTextContent('Not selected · click to add');
  });

  it('offers quick selections that replace the choice, pressed when they match it, and Clear', async () => {
    const { rerender } = render(<PlacePicker selected={[]} onChange={spy} scope={null} />);
    await user.click(screen.getByRole('button', { name: 'Peninsular' }));
    expect(spy.mock.lastCall[0]).toHaveLength(13);
    expect(spy.mock.lastCall[0]).toEqual(expect.arrayContaining(['PLS', 'JHR', 'KUL', 'PJY']));
    await user.click(screen.getByRole('button', { name: 'East Malaysia' }));
    expect([...spy.mock.lastCall[0]].sort()).toEqual(['LBN', 'SBH', 'SWK']);
    await user.click(screen.getByRole('button', { name: 'Whole Malaysia' }));
    expect(spy.mock.lastCall[0]).toHaveLength(16);
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();

    rerender(<PlacePicker selected={['SWK', 'LBN', 'SBH']} onChange={spy} scope={null} />);
    expect(screen.getByRole('button', { name: 'East Malaysia' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Peninsular' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(spy).toHaveBeenLastCalledWith([]);
  });

  it('counts and names the chosen places, and says what to do when none are chosen', () => {
    const { rerender } = render(<PlacePicker selected={['SGR', 'KUL', 'SWK']} onChange={spy} scope={null} />);
    expect(screen.getByText('3 places selected')).toBeInTheDocument();
    expect(screen.getByText(': Selangor, Kuala Lumpur and Sarawak')).toBeInTheDocument();
    rerender(<PlacePicker selected={[]} onChange={spy} scope={null} />);
    expect(screen.getByText('No places selected yet. Choose them on the map or in the list, or use a quick selection.')).toBeInTheDocument();
  });

  it('lists every place as a named checkbox in its region, narrowed by the search box', async () => {
    render(<PlacePicker selected={['SWK']} onChange={spy} scope={null} />);
    expect(screen.getAllByRole('checkbox')).toHaveLength(16);
    expect(screen.getByRole('checkbox', { name: 'Sarawak' })).toBeChecked();
    expect(within(screen.getByRole('group', { name: 'East Malaysia' })).getAllByRole('checkbox')).toHaveLength(3);
    await user.click(screen.getByRole('checkbox', { name: 'Negeri Sembilan' }));
    expect(spy).toHaveBeenLastCalledWith(['SWK', 'NSN']);

    await user.type(screen.getByRole('searchbox', { name: 'Search states and territories' }), 'sa');
    expect(screen.getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual(['Sabah', 'Sarawak']);
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'Atlantis');
    expect(screen.getByText('No state or federal territory matches "Atlantis".')).toBeInTheDocument();
  });

  it('stripes places outside a stated scope on the map and in the key, and never blocks choosing them', async () => {
    const { container } = render(<PlacePicker selected={['SWK']} onChange={spy} scope={SARAWAK_ONLY} />);
    expect(container.querySelectorAll('path[data-outside]')).toHaveLength(15);
    expect(container.querySelector('path[data-place="SWK"]')).not.toHaveAttribute('data-outside');
    expect(screen.getByText('Outside policy scope')).toBeInTheDocument();
    expect(within(map()).getByRole('button', { name: 'Sabah, outside policy scope' })).toBeEnabled();
    expect(container.querySelector('[data-outside-note]')).toBeNull();

    await user.click(within(map()).getByRole('button', { name: 'Sabah, outside policy scope' }));
    expect(spy).toHaveBeenLastCalledWith(['SWK', 'SBH']);
  });

  it('warns calmly, without blocking, when chosen places fall outside the stated scope', () => {
    const { container, rerender } = render(<PlacePicker selected={['SWK', 'SGR']} onChange={spy} scope={SARAWAK_ONLY} />);
    const note = container.querySelector('[data-outside-note]');
    expect(note).toHaveAttribute('role', 'status');
    expect(note).toHaveTextContent("Outside the policy's stated geographical scope");
    expect(note).toHaveTextContent(
      "Selangor is outside the policy's stated scope. You can still include Selangor to investigate geographical exclusion and potential unintended consequences.",
    );
    expect(screen.getByRole('checkbox', { name: /Selangor/ }).closest('label')).toHaveTextContent('Outside scope');

    rerender(<PlacePicker selected={['SWK', 'SGR', 'SBH']} onChange={spy} scope={SARAWAK_ONLY} />);
    expect(container.querySelector('[data-outside-note]')).toHaveTextContent('Selangor and Sabah are outside');
  });

  it('draws no stripes, key entry or warning when the policy names no limit or is nationwide', () => {
    const { container, rerender } = render(<PlacePicker selected={['SBH']} onChange={spy} scope={null} />);
    expect(container.querySelectorAll('path[data-outside]')).toHaveLength(0);
    expect(screen.queryByText('Outside policy scope')).not.toBeInTheDocument();
    rerender(<PlacePicker selected={['SBH']} onChange={spy} scope={{ kind: 'national', evidence: [] }} />);
    expect(container.querySelectorAll('path[data-outside]')).toHaveLength(0);
    expect(container.querySelector('[data-outside-note]')).toBeNull();
  });
});
