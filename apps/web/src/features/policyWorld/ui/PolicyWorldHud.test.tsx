import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { WorldCitizen, WorldData } from '../types';
import { PolicyWorldHud } from './PolicyWorldHud';
import { hudReducer, useHudController, type HudController, type HudControllerOptions, type HudState } from './useHudController';

// The HUD over the town: choosing a citizen, walking their stops, the ending under both versions, and the T switch.

const step = (label: string, result: 'pass' | 'blocked' | 'unclear' | 'info', clauseRef: string | null, text: string) => ({ label, result, clauseRef, text });

const aisyah: WorldCitizen = {
  id: 'CZ-0001',
  displayName: 'Aisyah binti Rahman',
  age: 34,
  district: 'Sarawak',
  traits: { householdIncome: 1500, householdType: 'married', eligibleChildren: 2 },
  outcome: { original: 'blocked', amended: 'eligible' },
  reason: {
    original: { clauseRef: '9', text: 'Not on the recipient list in clause 9' },
    amended: { clauseRef: '4', text: 'Income RM1,500 is within the limit in clause 4' },
  },
  change: 'newly_helped',
  journey: {
    original: {
      outcome: 'blocked',
      benefitRm: 0,
      steps: [
        step('Covered by this policy', 'pass', '4', 'Income RM1,500 is within the RM5,000 limit in clause 4'),
        step('On the recipient list', 'blocked', '9', 'Not on the recipient list in clause 9'),
        step('Applies through the app', 'pass', '10', 'Can use the app'),
      ],
    },
    amended: {
      outcome: 'eligible',
      benefitRm: 300,
      steps: [
        step('Covered by this policy', 'pass', '4', 'Income RM1,500 is within the RM5,000 limit in clause 4'),
        step('On the recipient list', 'pass', '9', 'The list check was dropped by the amendment'),
        step('Applies through the app', 'pass', '10', 'Can use the app'),
      ],
    },
  },
};

const ben: WorldCitizen = {
  id: 'CZ-0002',
  displayName: 'Ben anak Jugah',
  age: 61,
  district: 'Sabah',
  traits: { householdIncome: 2100, householdType: 'single' },
  outcome: { original: 'eligible', amended: 'eligible' },
  reason: { original: { clauseRef: '4', text: 'Within the limit' }, amended: { clauseRef: '4', text: 'Within the limit' } },
  change: 'same_helped',
  journey: {
    original: { outcome: 'eligible', benefitRm: 300, steps: [step('Covered by this policy', 'pass', '4', 'Within the limit')] },
    amended: { outcome: 'eligible', benefitRm: 300, steps: [step('Covered by this policy', 'pass', '4', 'Within the limit')] },
  },
};

const world: WorldData = {
  projectId: 'p-test',
  policyTitle: 'SKAS 2026',
  hasAmendment: true,
  citizens: [ben, aisyah],
  totals: {
    original: { eligible: 12, blocked: 30, unclear: 3, notCovered: 5 },
    amended: { eligible: 19, blocked: 23, unclear: 3, notCovered: 5 },
  },
  districts: ['Sabah', 'Sarawak'],
};

/** Renders the HUD and hands its controller back to the test. */
function renderHud(options: Partial<HudControllerOptions> = {}, onBack = vi.fn()) {
  const ref: { current: HudController | null } = { current: null };
  function Harness() {
    const hud = useHudController({ world, ...options });
    useEffect(() => { ref.current = hud; });
    return <div style={{ position: 'relative', width: 1100, height: 720 }}><PolicyWorldHud hud={hud} onBackToReport={onBack} engineHandlesT={false} /></div>;
  }
  render(<Harness />);
  return { hud: () => ref.current as HudController, onBack };
}

describe('PolicyWorldHud', () => {
  it('lists the people the amendment changes first, with their facts', () => {
    renderHud();
    const dialog = screen.getByRole('dialog', { name: 'Choose whose life to live' });
    const [changed, others] = within(dialog).getAllByRole('list') as [HTMLElement, HTMLElement];
    expect(within(changed).getByRole('button', { name: 'Play as Aisyah binti Rahman' })).toBeInTheDocument();
    expect(within(changed).getByText(/Age 34 · RM1,500 a month · Married couple · 2 children/)).toBeInTheDocument();
    expect(within(others).getByRole('button', { name: 'Play as Ben anak Jugah' })).toBeInTheDocument();
  });

  it('shows the live counter and switches the policy with T', () => {
    const { hud } = renderHud({ initialPlayerId: aisyah.id });
    expect(screen.getByTestId('impact-counter')).toHaveTextContent('Helped 12 → 19');
    expect(screen.getByTestId('impact-counter')).toHaveTextContent('Newly blocked 0');
    expect(screen.getByRole('radio', { name: /Original policy/ })).toHaveAttribute('aria-checked', 'true');

    fireEvent.keyDown(window, { key: 't' });
    expect(hud().state.version).toBe('amended');
    expect(screen.getByRole('radio', { name: /Amended policy/ })).toHaveAttribute('aria-checked', 'true');
  });

  it('opens each stop on arrival and ends the walk at a blocked stop with clause and reason', () => {
    const { hud } = renderHud({ initialPlayerId: aisyah.id });
    act(() => hud().events.onQuestProgress('journey', 1, 3));
    expect(screen.getByTestId('stop-card')).toHaveTextContent('Stop 1 of 3');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    act(() => hud().events.onQuestProgress('journey', 2, 3));
    const card = screen.getByTestId('stop-card');
    expect(card).toHaveTextContent('On the recipient list');
    expect(card).toHaveTextContent('Blocked');
    expect(card).toHaveTextContent('Clause 9');
    expect(card).toHaveTextContent('Not on the recipient list in clause 9');
    expect(within(card).getByTestId('stop-other-version')).toHaveTextContent('Passed');

    fireEvent.click(within(card).getByRole('button', { name: 'See how it ends' }));
    const ending = screen.getByRole('dialog', { name: 'How it ends for Aisyah binti Rahman' });
    expect(within(ending).getByTestId('received-original')).toHaveTextContent('RM0');
    expect(within(ending).getByTestId('received-amended')).toHaveTextContent('RM300');
    expect(within(ending).getAllByTestId('ending-difference')).toHaveLength(2);
  });

  it('replays the same citizen under the other version from the ending', () => {
    const { hud } = renderHud({ initialPlayerId: aisyah.id });
    act(() => hud().events.onQuestProgress('journey', 1, 3));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    act(() => hud().events.onQuestProgress('journey', 2, 3));
    fireEvent.click(screen.getByRole('button', { name: 'See how it ends' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replay under the amended policy' }));
    expect(hud().state).toMatchObject({ screen: 'playing', version: 'amended', reached: 0, playerId: aisyah.id });
  });

  it('pauses with Esc and goes back to the report', () => {
    const { onBack } = renderHud({ initialPlayerId: aisyah.id });
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Paused' })).getByRole('button', { name: 'Back to report' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('disables the amended side and hides the counter when there is no amendment', () => {
    const { hud } = renderHud({ world: { ...world, hasAmendment: false }, initialPlayerId: ben.id });
    expect(screen.getByRole('radio', { name: /Amended policy/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByTestId('impact-counter')).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 't' });
    expect(hud().state.version).toBe('original');
  });

  it('switches every HUD word to Bahasa Malaysia', () => {
    renderHud({ initialPlayerId: aisyah.id });
    fireEvent.click(screen.getByRole('radio', { name: 'Bahasa Malaysia' }));
    expect(screen.getByRole('radio', { name: /Dasar asal/ })).toHaveAttribute('aria-checked', 'true');
  });
});

describe('hudReducer', () => {
  const base: HudState = { screen: 'playing', version: 'original', lang: 'en', playerId: 'a', reached: 0, openStop: null, talkingTo: null };

  it('ignores an arrival it has already seen', () => {
    const once = hudReducer(base, { type: 'arrive', done: 1 });
    const twice = hudReducer({ ...once, openStop: null }, { type: 'arrive', done: 1 });
    expect(once.openStop).toBe(0);
    expect(twice.openStop).toBeNull();
  });

  it('resets the walk when the version changes', () => {
    const state = hudReducer({ ...base, screen: 'ending', reached: 3 }, { type: 'setVersion', version: 'amended' });
    expect(state).toMatchObject({ screen: 'playing', version: 'amended', reached: 0, openStop: null });
  });
});
