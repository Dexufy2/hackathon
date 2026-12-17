import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { figureClass } from '@utils/figure';
import { describe, expect, it, vi } from 'vitest';
import { ExploreScreen } from '../ExploreScreen';
import type { WorldCitizen, WorldData } from '../types';
import { PolicyWorldHud } from './PolicyWorldHud';
import { hudReducer, useHudController, type HudController, type HudControllerOptions, type HudState } from './useHudController';

vi.mock('../engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine')>();
  return {
    ...actual,
    mount: vi.fn(async () => ({
      startJourney: vi.fn(),
      setVersion: vi.fn(),
      setPaused: vi.fn(),
      focusCitizen: vi.fn(),
      getMinimap: vi.fn(() => ({ width: 100, height: 100, blocks: [], aidOffice: { x: 0, y: 0, w: 1, h: 1 }, player: null, citizens: [], stations: [], view: { yaw: 0, fov: 52 } })),
      destroy: vi.fn(),
    })),
  };
});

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
function renderHud(
  options: Partial<HudControllerOptions> = {},
  onBack = vi.fn(),
  hudProps: { isFullscreen?: boolean; onToggleFullscreen?: () => void } = {},
) {
  const ref: { current: HudController | null } = { current: null };
  function Harness() {
    const hud = useHudController({ world, ...options });
    useEffect(() => { ref.current = hud; });
    return (
      <div style={{ position: 'relative', width: 1100, height: 720 }}>
        <PolicyWorldHud hud={hud} onBackToReport={onBack} engineHandlesT={false} {...hudProps} />
      </div>
    );
  }
  render(<Harness />);
  return { hud: () => ref.current as HudController, onBack };
}

describe('PolicyWorldHud', () => {
  it('shows only newly helped citizens when an amendment helps people, hiding everyone else', () => {
    renderHud();
    const dialog = screen.getByRole('dialog', { name: 'Choose whose life to live' });
    const list = within(dialog).getByTestId('helped-citizen-list');
    expect(within(list).getByRole('button', { name: 'Play as Aisyah binti Rahman' })).toBeInTheDocument();
    expect(within(list).getByText(/Age 34 · RM1,500 a month · Married couple · 2 children/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Play as Ben anak Jugah' })).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Everyone else')).not.toBeInTheDocument();
  });

  it('shows only eligible citizens under the original policy when there is no amendment', () => {
    const blocked: WorldCitizen = {
      ...aisyah,
      id: 'CZ-0003',
      displayName: 'Farid bin Yusof',
      outcome: { original: 'blocked', amended: 'blocked' },
      change: 'same_blocked',
    };
    renderHud({ world: { ...world, hasAmendment: false, citizens: [ben, aisyah, blocked] } });
    const dialog = screen.getByRole('dialog', { name: 'Choose whose life to live' });
    expect(within(dialog).getByRole('button', { name: 'Play as Ben anak Jugah' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Play as Aisyah binti Rahman' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Play as Farid bin Yusof' })).not.toBeInTheDocument();
  });

  it('falls back to all citizens with a plain note only when zero citizens are eligible', () => {
    const unhelped: WorldCitizen = {
      ...aisyah,
      id: 'CZ-0004',
      displayName: 'Siti binti Omar',
      outcome: { original: 'blocked', amended: 'blocked' },
      change: 'same_blocked',
    };
    renderHud({ world: { ...world, hasAmendment: false, citizens: [unhelped] } });
    const dialog = screen.getByRole('dialog', { name: 'Choose whose life to live' });
    expect(within(dialog).getByText(/No test citizen can claim in these results/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Play as Siti binti Omar' })).toBeInTheDocument();
  });

  it('shows the live counter and switches the policy with T, showing a version toast', () => {
    const { hud } = renderHud({ initialPlayerId: aisyah.id });
    expect(screen.getByTestId('impact-counter')).toHaveTextContent('Can claim 12 of 50 → 19 of 50');
    expect(screen.getByTestId('impact-counter')).toHaveTextContent('RM300 in aid for people who can now claim');
    expect(screen.getByTestId('impact-counter')).toHaveTextContent('No one newly blocked');
    expect(screen.getByRole('radio', { name: /Original policy/ })).toHaveAttribute('aria-checked', 'true');

    fireEvent.keyDown(window, { key: 't' });
    expect(hud().state.version).toBe('amended');
    expect(screen.getByRole('radio', { name: /Amended policy/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('version-toast')).toHaveTextContent('Amended policy active — walk restarted to compare');
  });

  it('opens each stop on arrival and ends the walk at a blocked stop with clause and reason', () => {
    const { hud } = renderHud({ initialPlayerId: aisyah.id });
    act(() => hud().events.onQuestProgress('journey', 1, 3));
    expect(screen.getByTestId('stop-card')).toHaveTextContent('Stop 1 of 3');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    act(() => hud().events.onQuestProgress('journey', 2, 3));
    const card = screen.getByTestId('stop-card');
    expect(card).toHaveTextContent('Can the citizen complete on the recipient list?');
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

  it('sets the ending\'s aid figure as a shared headline figure, so "RM1,100" has no gap around the comma', () => {
    const citizen = { ...aisyah, journey: { ...aisyah.journey, amended: { ...aisyah.journey.amended, benefitRm: 1100 } } };
    const { hud } = renderHud({ initialPlayerId: citizen.id, world: { ...world, citizens: [citizen] } });
    act(() => hud().events.onQuestProgress('journey', 2, 3));
    fireEvent.click(screen.getByRole('button', { name: 'See how it ends' }));
    const figure = screen.getByTestId('received-amended');
    expect(figure.textContent).toBe('RM1,100');
    for (const token of figureClass.split(' ')) expect(figure).toHaveClass(token);
    expect(figure).not.toHaveClass('font-num');
  });

  it('keeps a rewritten check alongside its original clause', () => {
    const amended = aisyah.journey.amended;
    const citizen = { ...aisyah, journey: { ...aisyah.journey, amended: {
      ...amended, steps: amended.steps.map((item) => item.clauseRef === '9' ? { ...item, label: 'New list check' } : item),
    } } };
    const { hud } = renderHud({ initialPlayerId: citizen.id, world: { ...world, citizens: [citizen] } });
    act(() => hud().events.onQuestProgress('journey', 2, 2));
    expect(screen.getByTestId('stop-other-version')).toHaveTextContent('The list check was dropped');
  });

  it('compares the right clause when two stops share a label', () => {
    const citizen = {
      ...aisyah,
      journey: {
        original: { ...aisyah.journey.original, steps: [
          step('Recipient list', 'pass', '3', 'First check'),
          step('Recipient list', 'blocked', '7', 'Second check'),
        ] },
        amended: { ...aisyah.journey.amended, steps: [
          step('Recipient list', 'pass', '3', 'First check'),
          step('Recipient list', 'pass', '7', 'Second check now passes'),
        ] },
      },
    };
    const { hud } = renderHud({ initialPlayerId: citizen.id, world: { ...world, citizens: [citizen] } });
    act(() => hud().events.onQuestProgress('journey', 2, 2));
    expect(screen.getByTestId('stop-other-version')).toHaveTextContent('Second check now passes');
    fireEvent.click(screen.getByRole('button', { name: 'See how it ends' }));
    expect(screen.getByTestId('ending-difference')).toHaveTextContent('Second check now passes');
  });

  it('pairs a reworded first check across versions, so stop 1 collapses cleanly and the ending never says "Not reached yet" for it', () => {
    const covered = (label: string) => ({ ...step(label, 'pass', '2', 'Citizenship "Malaysian citizen" is one of those listed in clause 2'), kind: 'required' as const });
    const citizen: WorldCitizen = {
      ...aisyah,
      journey: {
        original: { ...aisyah.journey.original, steps: [covered('Who is covered: All recipients — citizen resident in Sarawak'), ...aisyah.journey.original.steps.slice(1)] },
        amended: { ...aisyah.journey.amended, steps: [covered('Who is covered: Everyone: citizen residing in Sarawak'), ...aisyah.journey.amended.steps.slice(1)] },
      },
    };
    const { hud } = renderHud({ initialPlayerId: citizen.id, world: { ...world, citizens: [citizen] } });
    act(() => hud().events.onQuestProgress('journey', 1, 3));
    const other = screen.getByTestId('stop-other-version');
    expect(other).toHaveTextContent('Same under the amended policy.');
    expect(other).not.toHaveTextContent('Not reached yet');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    act(() => hud().events.onQuestProgress('journey', 2, 3));
    fireEvent.click(screen.getByRole('button', { name: 'See how it ends' }));
    const rows = screen.getAllByTestId('ending-difference');
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row).not.toHaveTextContent('Who is covered');
  });

  it('collapses identical checks under the other version into one concise line', () => {
    const { hud } = renderHud({ initialPlayerId: aisyah.id });
    act(() => hud().events.onQuestProgress('journey', 1, 3));
    const other = screen.getByTestId('stop-other-version');
    expect(other).toHaveTextContent('Same under the amended policy.');
  });

  it('shows headline payoff and "Does not get this far" in ending details, and Exit full screen in PauseCard', () => {
    const onToggle = vi.fn();
    const { hud } = renderHud({ initialPlayerId: aisyah.id }, vi.fn(), { isFullscreen: true, onToggleFullscreen: onToggle });
    fireEvent.keyDown(window, { key: 'Escape' });
    const pauseDialog = screen.getByRole('dialog', { name: 'Paused' });
    expect(within(pauseDialog).getByText('Drag mouse')).toBeInTheDocument();
    fireEvent.click(within(pauseDialog).getByRole('button', { name: 'Exit full screen' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    fireEvent.click(within(pauseDialog).getByRole('button', { name: 'Resume' }));

    act(() => hud().events.onQuestProgress('journey', 2, 3));
    fireEvent.click(screen.getByRole('button', { name: 'See how it ends' }));
    const ending = screen.getByRole('dialog', { name: 'How it ends for Aisyah binti Rahman' });
    expect(ending).toHaveTextContent('Under the amendment, Aisyah gets RM300.');
    expect(ending).toHaveTextContent('Aisyah is 1 of 1 people this change newly helps');
    expect(ending).toHaveTextContent('Does not get this far');
    expect(ending).not.toHaveTextContent('Not reached yet');
  });

  it('hides the aid row when the policy states no amount', () => {
    const silent: WorldCitizen = { ...aisyah, journey: {
      original: { ...aisyah.journey.original, benefitRm: null }, amended: { ...aisyah.journey.amended, benefitRm: null },
    } };
    const { hud } = renderHud({ initialPlayerId: silent.id, world: { ...world, citizens: [silent] } });
    act(() => hud().events.onQuestProgress('journey', 1, 3));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    act(() => hud().events.onQuestProgress('journey', 2, 3));
    fireEvent.click(screen.getByRole('button', { name: 'See how it ends' }));
    const ending = screen.getByRole('dialog', { name: 'How it ends for Aisyah binti Rahman' });
    expect(within(ending).queryByText('Aid under this policy')).not.toBeInTheDocument();
    expect(within(ending).queryByText('No amount stated')).not.toBeInTheDocument();
  });

  it('starts the next citizen under the original policy after an amended replay', () => {
    const { hud } = renderHud({ initialPlayerId: aisyah.id });
    act(() => hud().setVersion('amended'));
    act(() => hud().events.onQuestProgress('journey', 3, 3));
    fireEvent.click(screen.getByRole('button', { name: 'See how it ends' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose someone else' }));
    expect(hud().state).toMatchObject({ screen: 'select', version: 'original', playerId: null });
  });

  it('shows the stop\'s check and reason in Bahasa Malaysia', () => {
    const citizen: WorldCitizen = { ...aisyah, journey: { ...aisyah.journey, original: { ...aisyah.journey.original, steps: [
      { ...step('Who is covered: Household', 'pass', '3', 'Household type "married" is one of those listed and household income RM3,200 is within the RM5,000 limit in clause 3'), kind: 'category' },
      { ...step('Recipient list', 'blocked', '2', 'Not on the recipient list, and clause 2 allows no appeal'), kind: 'list' },
    ] } } };
    const { hud } = renderHud({ initialPlayerId: citizen.id, world: { ...world, citizens: [citizen] }, initialLang: 'ms' });
    act(() => hud().events.onQuestProgress('journey', 1, 2));
    const card = screen.getByTestId('stop-card');
    expect(card).toHaveTextContent('Adakah isi rumah ini layak?');
    expect(card).toHaveTextContent('Di bawah fasal 3, jenis isi rumah berkahwin diliputi. Pendapatan isi rumah RM3,200 sebulan dalam had RM5,000.');
    expect(card).not.toHaveTextContent('Who is covered');
  });

  it('shows an appeal as Allowed via appeal, never Passed, on both StopCard and EndingCard', () => {
    const appealCitizen: WorldCitizen = {
      ...aisyah,
      journey: {
        ...aisyah.journey,
        amended: {
          ...aisyah.journey.amended,
          steps: [
            aisyah.journey.amended.steps[0]!,
            { ...step('Recipient list', 'pass', '9', 'Not on the recipient list, but clause 9 allows an appeal'), kind: 'list' },
            aisyah.journey.amended.steps[2]!,
          ],
        },
      },
    };
    const { hud } = renderHud({ initialPlayerId: appealCitizen.id, world: { ...world, citizens: [appealCitizen] } });
    act(() => hud().setVersion('amended'));
    act(() => hud().events.onQuestProgress('journey', 2, 3));
    const card = screen.getByTestId('stop-card');
    expect(card).toHaveTextContent('Allowed via appeal');
    expect(card).not.toHaveTextContent('Passed');
    expect(card).toHaveTextContent('Clause 9 lets them appeal');

    fireEvent.click(within(card).getByRole('button', { name: 'Continue' }));
    act(() => hud().events.onQuestProgress('journey', 3, 3));
    fireEvent.click(screen.getByRole('button', { name: 'See how it ends' }));
    const ending = screen.getByRole('dialog', { name: 'How it ends for Aisyah binti Rahman' });
    expect(ending).toHaveTextContent('Allowed via appeal');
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

  it('pauses with Esc, lists 3D and car controls, and goes back to the report', () => {
    const { onBack } = renderHud({ initialPlayerId: aisyah.id });
    fireEvent.keyDown(window, { key: 'Escape' });
    const dialog = screen.getByRole('dialog', { name: 'Paused' });
    expect(within(dialog).getByText('Move / drive')).toBeInTheDocument();
    expect(within(dialog).getByText('Look around')).toBeInTheDocument();
    expect(within(dialog).getByText('Get in or out of car')).toBeInTheDocument();
    expect(within(dialog).getByText('Switch camera view')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Back to report' }));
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
    renderHud({ initialPlayerId: aisyah.id }, vi.fn(), { isFullscreen: false, onToggleFullscreen: vi.fn() });
    fireEvent.click(screen.getByRole('radio', { name: 'Bahasa Malaysia' }));
    expect(screen.getByRole('radio', { name: /Dasar asal/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('fullscreen-toggle')).toHaveTextContent('Skrin penuh');
  });

  it('renders Full screen and Exit full screen button states', () => {
    const onToggle = vi.fn();
    renderHud({ initialPlayerId: aisyah.id }, vi.fn(), { isFullscreen: false, onToggleFullscreen: onToggle });
    const button = screen.getByTestId('fullscreen-toggle');
    expect(button).toHaveTextContent('Full screen');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});

describe('ExploreScreen fullscreen', () => {
  it('toggles theater fallback fullscreen when requestFullscreen is unavailable or rejects, and exits cleanly', async () => {
    render(<ExploreScreen world={world} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play as Aisyah binti Rahman' }));

    const stage = screen.getByTestId('policy-world-stage');
    stage.requestFullscreen = vi.fn().mockRejectedValue(new Error('blocked'));

    const toggle = screen.getByTestId('fullscreen-toggle');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveTextContent('Full screen');

    fireEvent.click(toggle);
    await waitFor(() => {
      expect(screen.getByTestId('fullscreen-toggle')).toHaveAttribute('aria-pressed', 'true');
    });
    expect(screen.getByTestId('fullscreen-toggle')).toHaveTextContent('Exit full screen');
    expect(stage.className).toContain('fixed inset-0');

    fireEvent.click(screen.getByTestId('fullscreen-toggle'));
    await waitFor(() => {
      expect(screen.getByTestId('fullscreen-toggle')).toHaveAttribute('aria-pressed', 'false');
    });
    expect(screen.getByTestId('fullscreen-toggle')).toHaveTextContent('Full screen');
  });

  it('syncs with native requestFullscreen and fullscreenchange events', async () => {
    render(<ExploreScreen world={world} onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play as Aisyah binti Rahman' }));

    const stage = screen.getByTestId('policy-world-stage');
    let fsElement: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fsElement });
    const exitSpy = vi.fn(async () => {
      fsElement = null;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitSpy });
    stage.requestFullscreen = vi.fn(async () => {
      fsElement = stage;
      document.dispatchEvent(new Event('fullscreenchange'));
    });

    fireEvent.click(screen.getByTestId('fullscreen-toggle'));
    await waitFor(() => {
      expect(screen.getByTestId('fullscreen-toggle')).toHaveAttribute('aria-pressed', 'true');
    });
    expect(stage.requestFullscreen).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('fullscreen-toggle'));
    await waitFor(() => {
      expect(screen.getByTestId('fullscreen-toggle')).toHaveAttribute('aria-pressed', 'false');
    });
    expect(exitSpy).toHaveBeenCalledTimes(1);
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

  it('goes back to the original policy when the officer chooses someone else', () => {
    expect(hudReducer({ ...base, screen: 'ending', version: 'amended' }, { type: 'chooseAnother' })).toMatchObject({ screen: 'select', version: 'original', playerId: null });
  });

  it('resets the walk when the version changes', () => {
    const state = hudReducer({ ...base, screen: 'ending', reached: 3 }, { type: 'setVersion', version: 'amended' });
    expect(state).toMatchObject({ screen: 'playing', version: 'amended', reached: 0, openStop: null });
  });
});

describe('CitizenSelect tabs (Valkra)', () => {
  const farid: WorldCitizen = {
    ...aisyah,
    id: 'CZ-0005',
    displayName: 'Farid bin Yusof',
    outcome: { original: 'eligible', amended: 'blocked' },
    change: 'newly_blocked',
  };

  it('sorts the town into Gains aid, Loses aid and No change, opening Gains aid', () => {
    renderHud({ world: { ...world, citizens: [ben, aisyah, farid] } });
    const dialog = screen.getByRole('dialog', { name: 'Choose whose life to live' });
    const tabs = within(dialog).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Gains aid1', 'Loses aid1', 'No change1']);
    expect(within(dialog).getByRole('tab', { name: /Gains aid/ })).toHaveAttribute('aria-selected', 'true');
    expect(within(dialog).getByRole('button', { name: 'Play as Aisyah binti Rahman' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Play as Farid bin Yusof' })).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('tab', { name: /Loses aid/ }));
    expect(within(dialog).getByRole('button', { name: 'Play as Farid bin Yusof' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Play as Aisyah binti Rahman' })).not.toBeInTheDocument();

    fireEvent.keyDown(within(dialog).getByRole('tablist'), { key: 'ArrowRight' });
    expect(within(dialog).getByRole('tab', { name: /No change/ })).toHaveAttribute('aria-selected', 'true');
    expect(within(dialog).getByRole('button', { name: 'Play as Ben anak Jugah' })).toBeInTheDocument();
  });

  it('says plainly when a tab is empty, and opens the first tab with anyone in it', () => {
    renderHud({ world: { ...world, citizens: [ben, farid] } });
    const dialog = screen.getByRole('dialog', { name: 'Choose whose life to live' });
    expect(within(dialog).getByRole('tab', { name: /Loses aid/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(within(dialog).getByRole('tab', { name: /Gains aid/ }));
    expect(within(dialog).getByText('Nobody gains aid from the amendment.')).toBeInTheDocument();
  });
});

describe('appeals and the journey count (Valkra)', () => {
  // Agnes reaches a claim only because clause 3 lets her appeal being off the recipient list.
  const agnes: WorldCitizen = {
    ...aisyah,
    id: 'CZ-0006',
    displayName: 'Agnes anak Ladi',
    journey: {
      original: aisyah.journey.original,
      amended: {
        outcome: 'eligible',
        benefitRm: 1100,
        steps: [
          step('Covered by this policy', 'pass', '4', 'Income RM1,500 is within the RM5,000 limit in clause 4'),
          { ...step('Recipient list', 'pass', '3', 'Not on the recipient list, but clause 3 allows an appeal'), kind: 'list' as const },
        ],
      },
    },
  };

  it('marks a claim that rests on an appeal as "Allowed via appeal" in the picker, never as a sure claim', () => {
    renderHud({ world: { ...world, citizens: [ben, agnes] } });
    const dialog = screen.getByRole('dialog', { name: 'Choose whose life to live' });
    const card = within(dialog).getByRole('button', { name: 'Play as Agnes anak Ladi' });
    expect(card.querySelector('[data-appeal]')).toHaveTextContent('Allowed via appeal');
  });

  it('heads the ending with the appeal and shows the amended outcome as not yet settled', () => {
    const { hud } = renderHud({ world: { ...world, citizens: [ben, agnes] }, initialPlayerId: agnes.id });
    act(() => hud().events.onQuestProgress('journey', 2, 3));
    fireEvent.click(within(screen.getByTestId('stop-card')).getByRole('button', { name: 'See how it ends' }));
    const ending = screen.getByRole('dialog', { name: 'How it ends for Agnes anak Ladi' });
    expect(ending).toHaveTextContent('The amendment opens a way for Agnes to claim RM1,100, if an appeal succeeds.');
    const amended = within(ending).getByRole('region', { name: 'Amended policy' });
    expect(amended.querySelector('[data-outcome="eligible"]')).toHaveAttribute('data-appeal', 'true');
    expect(amended.querySelector('[data-outcome="eligible"]')).toHaveTextContent('Allowed via appeal');
    expect(within(ending).getByTestId('ending-reason-original')).toHaveTextContent('Not on the recipient list in clause 9');
  });

  it('counts the journey as "Stop n of total", never as a bare 0', () => {
    const { hud } = renderHud({ initialPlayerId: aisyah.id });
    expect(screen.getByTestId('journey-count')).toHaveTextContent('Stop 1 of 3');
    act(() => hud().events.onQuestProgress('journey', 1, 3));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByTestId('journey-count')).toHaveTextContent('Stop 2 of 3');
  });
});
