import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { fixtureCitizens, fixtureModel, type Citizen, type Outcome, type ProjectResponse as Project, type RetestResult, type Transition, type TransitionKind } from '@civic/core';
import { colors } from '@constants/theme';
import { playStateOf, usePlayAsCitizen } from '@hooks/usePlayAsCitizen';
import { OutcomeFlowChart } from './OutcomeFlowChart';
import { flowChartWords } from './revisionsCopy';
import { ResultsScreen } from './ResultsScreen';
import { TransitionTable } from './TransitionTable';

/** Builds a minimal test citizen record with an id and name. */
function citizen(id: string, name: string): Citizen {
  return { id, name, story: '', facts: [], origin: 'pairwise', round: 1, createdInVersion: 1 };
}

/** Builds a retest result from explicit transitions. */
function makeResult(
  transitions: Transition[],
  extra: Partial<RetestResult> = {},
): RetestResult {
  const counts: RetestResult['counts'] = {
    fixed: 0,
    still_broken: 0,
    side_effect: 0,
    intended_change: 0,
    still_works: 0,
    unchanged_other: 0,
  };
  for (const t of transitions) counts[t.kind] += 1;
  return { fromVersion: 1, toVersion: 2, transitions, newIssueKeys: [], counts, ...extra };
}

/** Creates n transitions for one before -> after pair. */
function batch(prefix: string, count: number, before: Outcome, after: Outcome, kind: TransitionKind): Transition[] {
  return Array.from({ length: count }, (_, i) => ({
    citizenId: `${prefix}${i + 1}`,
    before,
    after,
    kind,
  }));
}

describe('OutcomeFlowChart', () => {
  it('renders an accessible SVG with destination-coloured bands and a screen-reader list', () => {
    // BUDI MADANI shape: Blocked -> Unclear (16) must take Unclear colour, and no Can claim box is drawn.
    const transitions = [
      ...batch('U', 16, 'blocked', 'unknown', 'unchanged_other'),
      ...batch('B', 2, 'blocked', 'blocked', 'still_broken'),
    ];
    const result = makeResult(transitions, {
      impactDelta: {
        fromVersion: 1,
        toVersion: 2,
        eligibleHouseholdsDelta: 0,
        eligiblePctDelta: 0,
        blockedHouseholdsDelta: -100,
        blockedPctDelta: -1,
        notCoveredHouseholdsDelta: 0,
        notCoveredPctDelta: 0,
        unclearHouseholdsDelta: 100,
        unclearPctDelta: 1,
        byStateDelta: [],
        assumedCoverage: true,
      },
    });
    const citizens = transitions.map((t, i) => citizen(t.citizenId, `Citizen ${i + 1}`));

    const { container } = render(<OutcomeFlowChart result={result} citizens={citizens} />);

    const svg = screen.getByRole('img', { name: 'How 18 test citizens moved from version 1 to version 2' });
    expect(svg).toBeInTheDocument();
    // No interactive/focusable children inside the role="img" SVG (avoids axe nested-interactive).
    expect(svg.querySelector('[role="button"], [tabindex]')).toBeNull();
    expect(screen.getByRole('button', { name: '16 test citizens: Blocked to Unclear' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: '2 test citizens: Blocked to Blocked' })).toHaveAttribute('aria-pressed', 'false');

    // No Can claim box when nobody can claim before or after.
    expect(container.querySelector('[data-box-outcome="route_open"]')).toBeNull();

    // Blocked -> Unclear band uses the Unclear ink colour, never the Can claim green.
    const blockedToUnclear = container.querySelector('[data-band="blocked->unknown"]');
    expect(blockedToUnclear?.getAttribute('data-band-color')).toBe(colors.unknown);
    expect(blockedToUnclear?.getAttribute('data-band-color')).not.toBe(colors.can);
    // The Blocked -> Blocked band kept its outcome, so it is plain grey rather than Blocked red.
    expect(container.querySelector('[data-band="blocked->blocked"]')?.getAttribute('data-band-color')).toBe(colors.flowKept);

    // No band leaves Can claim, so no note about the Regressions card; the assumed note speaks of test citizens, never households.
    expect(screen.queryByText(/Regressions card/)).not.toBeInTheDocument();
    expect(screen.queryByText(/No card above counts/)).not.toBeInTheDocument();
    expect(screen.getByText(flowChartWords.assumedNote)).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/households/i);

    // Dots are aria-hidden and not focusable.
    const dotGroup = container.querySelector('[data-slot="flow-dots"]');
    expect(dotGroup).toHaveAttribute('aria-hidden', 'true');
    expect(dotGroup?.querySelectorAll('circle')).toHaveLength(18);
  });

  it('opens a band citizen list (capped at 12 with "and N more"), supports Play as this citizen, and closes with Clear or Escape', async () => {
    const user = userEvent.setup();
    const transitions = batch('H', 15, 'blocked', 'route_open', 'fixed');
    const citizens = transitions.map((t, i) => citizen(t.citizenId, `Aminah ${i + 1}`));
    const onPlay = vi.fn();

    render(
      <OutcomeFlowChart
        result={makeResult(transitions)}
        citizens={citizens}
        canExplore={true}
        onPlayCitizen={onPlay}
      />,
    );

    const bandButton = screen.getByRole('button', { name: '15 test citizens: Blocked to Can claim' });
    await user.click(bandButton);
    expect(bandButton).toHaveAttribute('aria-pressed', 'true');

    const drawer = screen.getByRole('region', { name: '15 test citizens: Blocked → Can claim' });
    expect(within(drawer).getByText('Aminah 1')).toBeInTheDocument();
    expect(within(drawer).getByText('Aminah 12')).toBeInTheDocument();
    expect(within(drawer).queryByText('Aminah 13')).not.toBeInTheDocument();
    expect(within(drawer).getByText('and 3 more')).toBeInTheDocument();

    const playButtons = within(drawer).getAllByRole('button', { name: /Play as this citizen/ });
    expect(playButtons).toHaveLength(12);
    await user.click(playButtons[0]!);
    expect(onPlay).toHaveBeenCalledWith('H1');

    // Escape closes the list and returns focus to the band.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: '15 test citizens: Blocked → Can claim' })).not.toBeInTheDocument();
    expect(bandButton).toHaveFocus();

    // Reopen via keyboard Enter, then close via Clear.
    await user.keyboard('{Enter}');
    const reopened = screen.getByRole('region', { name: '15 test citizens: Blocked → Can claim' });
    await user.click(within(reopened).getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('region', { name: '15 test citizens: Blocked → Can claim' })).not.toBeInTheDocument();
    expect(bandButton).toHaveFocus();
  });

  it('hides Play as this citizen buttons when Explore is locked', async () => {
    const user = userEvent.setup();
    const transitions = batch('H', 2, 'blocked', 'route_open', 'fixed');
    const citizens = [citizen('H1', 'Bob'), citizen('H2', 'Siti')];

    render(
      <OutcomeFlowChart
        result={makeResult(transitions)}
        citizens={citizens}
        canExplore={false}
        onPlayCitizen={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: '2 test citizens: Blocked to Can claim' }));
    const drawer = screen.getByRole('region', { name: '2 test citizens: Blocked → Can claim' });
    expect(within(drawer).getByText('Bob')).toBeInTheDocument();
    expect(within(drawer).queryByRole('button', { name: /Play as this citizen/ })).not.toBeInTheDocument();
  });

  it('badges only the bands that moved and draws Unclear solid, with no dashed box, band or badge', () => {
    const transitions = [
      ...batch('M', 4, 'route_open', 'unknown', 'unchanged_other'),
      ...batch('K', 3, 'unknown', 'unknown', 'unchanged_other'),
      ...batch('F', 2, 'blocked', 'route_open', 'fixed'),
    ];
    render(<OutcomeFlowChart result={makeResult(transitions)} citizens={[]} />);
    const svg = screen.getByRole('img', { name: 'How 9 test citizens moved from version 1 to version 2' });

    // Positive controls: Unclear boxes on both sides, a move into Unclear and a kept Unclear band are all drawn.
    expect(svg.querySelector('[data-box-side="before"][data-box-outcome="unknown"]')).not.toBeNull();
    expect(svg.querySelector('[data-box-side="after"][data-box-outcome="unknown"]')).not.toBeNull();
    expect(svg.querySelector('[data-band="route_open->unknown"]')?.getAttribute('data-band-color')).toBe(colors.unknown);
    expect(svg.querySelector('[data-band="unknown->unknown"]')?.getAttribute('data-band-color')).toBe(colors.flowKept);

    // Only the moves carry a count badge; the kept band keeps its button and its count for screen readers.
    expect(svg.querySelector('[data-band-badge="route_open->unknown"]')).toHaveTextContent('4');
    expect(svg.querySelector('[data-band-badge="blocked->route_open"]')).toHaveTextContent('2');
    expect(svg.querySelector('[data-band-badge="unknown->unknown"]')).toBeNull();
    expect(screen.getByRole('button', { name: '3 test citizens: Unclear to Unclear' })).toBeInTheDocument();

    // Unclear is solid: no box frame, band or badge is dashed. Only the Unclear sign icon in each box keeps its dashed
    // circle, because that is the status's shape.
    const chartDashes = [...svg.querySelectorAll('[stroke-dasharray]')].filter((el) => el.closest('svg svg') === null);
    expect(chartDashes).toEqual([]);
    expect(svg.querySelectorAll('[data-box-outcome="unknown"] svg circle[stroke-dasharray]')).toHaveLength(2);
  });

  it('explains each move out of Can claim only when the chart has that band (STR & SARA shape)', () => {
    const transitions = [
      ...batch('A', 2, 'route_open', 'blocked', 'side_effect'),
      ...batch('B', 1, 'route_open', 'unknown', 'unchanged_other'),
      ...batch('C', 3, 'route_open', 'route_open', 'still_works'),
    ];
    render(<OutcomeFlowChart result={makeResult(transitions)} citizens={[]} />);
    expect(
      screen.getByText('This chart counts every move, so Can claim to Blocked can be higher than the Regressions card, which leaves out intended changes.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('No card above counts Can claim to Unclear, because only moves to Blocked or Not covered by this policy are regressions.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(flowChartWords.assumedNote)).not.toBeInTheDocument();
  });

  it('names Not covered in the Regressions note and shows no Unclear note when nobody moved to Unclear', () => {
    const transitions = [
      ...batch('A', 1, 'route_open', 'blocked', 'side_effect'),
      ...batch('B', 2, 'route_open', 'excluded', 'intended_change'),
    ];
    render(<OutcomeFlowChart result={makeResult(transitions)} citizens={[]} />);
    expect(screen.getByText(/so Can claim to Blocked or Not covered by this policy can be higher than the Regressions card/)).toBeInTheDocument();
    expect(screen.queryByText(/No card above counts/)).not.toBeInTheDocument();
  });

  it('shows every band as a list row with both outcome tags and its count, named for screen readers', () => {
    const transitions = [...batch('A', 3, 'blocked', 'route_open', 'fixed'), ...batch('B', 1, 'route_open', 'unknown', 'unchanged_other')];
    render(<OutcomeFlowChart result={makeResult(transitions)} citizens={[]} />);
    const row = screen.getByRole('button', { name: '3 test citizens: Blocked to Can claim' });
    expect(within(row).getByText('Blocked')).toBeInTheDocument();
    expect(within(row).getByText('Can claim')).toBeInTheDocument();
    expect(within(row).getByText('3')).toBeInTheDocument();
    expect(row.closest('ul')).toHaveClass('sm:sr-only');
  });

  it('notes dot sampling in the caption when more than 300 test citizens are present', () => {
    const transitions = batch('S', 350, 'route_open', 'route_open', 'still_works');
    const { container } = render(<OutcomeFlowChart result={makeResult(transitions)} citizens={[]} />);
    expect(screen.getByText(/Showing 300 evenly sampled dots for 350 test citizens/)).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="flow-dots"] circle')).toHaveLength(300);
  });

  it('always shows Replay and runs full motion even when prefers-reduced-motion matches', () => {
    const original = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent: () => false,
      }),
    });
    try {
      const transitions = batch('M', 4, 'blocked', 'route_open', 'fixed');
      render(<OutcomeFlowChart result={makeResult(transitions)} citizens={[]} />);
      expect(screen.getByRole('button', { name: 'Replay how test citizens moved' })).toBeInTheDocument();
    } finally {
      Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: original });
    }
  });

  it('keeps the static chart intact when Replay is pressed and disconnects IntersectionObserver on unmount', async () => {
    const user = userEvent.setup();
    const observe = vi.fn();
    const disconnect = vi.fn();
    let trigger: ((entries: IntersectionObserverEntry[]) => void) | undefined;
    class FakeObserver {
      constructor(cb: IntersectionObserverCallback) {
        trigger = (entries) => cb(entries, this as unknown as IntersectionObserver);
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
      takeRecords = () => [];
      root = null;
      rootMargin = '';
      thresholds = [0.25];
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    try {
      const transitions = batch('R', 4, 'blocked', 'route_open', 'fixed');
      const { container, unmount } = render(<OutcomeFlowChart result={makeResult(transitions)} citizens={[]} />);
      expect(observe).toHaveBeenCalledOnce();
      trigger?.([{ isIntersecting: true } as IntersectionObserverEntry]);
      expect(disconnect).toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Replay how test citizens moved' }));
      expect(container.querySelectorAll('[data-slot="flow-dots"] circle')).toHaveLength(4);
      unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('TransitionTable Play as citizen action', () => {
  it('shows a "Play as <name>" button on each listed row when Explore is open and hides it when locked', async () => {
    const user = userEvent.setup();
    const transitions: Transition[] = [
      { citizenId: 'H2', before: 'blocked', after: 'route_open', kind: 'fixed' },
      { citizenId: 'H7', before: 'route_open', after: 'blocked', kind: 'side_effect' },
    ];
    const citizens = [citizen('H2', 'Bob'), citizen('H7', 'Siti')];
    const onPlay = vi.fn();

    const { rerender } = render(
      <TransitionTable
        result={makeResult(transitions)}
        citizens={citizens}
        canExplore={true}
        onPlayCitizen={onPlay}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Play as Siti' }));
    expect(onPlay).toHaveBeenCalledWith('H7');
    expect(screen.getByRole('button', { name: 'Play as Bob' })).toBeInTheDocument();

    rerender(
      <TransitionTable
        result={makeResult(transitions)}
        citizens={citizens}
        canExplore={false}
        onPlayCitizen={onPlay}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Play as Siti' })).not.toBeInTheDocument();
  });
});

describe('ResultsScreen flow chart and Explore wiring', () => {
  it('places OutcomeFlowChart under RetestCounts and above RetestImpactDeltaCard, and opens Explore with citizenId state', async () => {
    const user = userEvent.setup();
    const suite = fixtureCitizens();
    const model = fixtureModel(['app', 'counter']);
    const result = makeResult(
      [
        { citizenId: 'H2', before: 'blocked', after: 'route_open', kind: 'fixed' },
        { citizenId: 'H7', before: 'route_open', after: 'blocked', kind: 'side_effect' },
      ],
      {
        impactDelta: {
          fromVersion: 1,
          toVersion: 2,
          eligibleHouseholdsDelta: 100,
          eligiblePctDelta: 1,
          blockedHouseholdsDelta: -100,
          blockedPctDelta: -1,
          notCoveredHouseholdsDelta: 0,
          notCoveredPctDelta: 0,
          unclearHouseholdsDelta: 0,
          unclearPctDelta: 0,
          byStateDelta: [],
        },
      },
    );
    const project: Project = {
      id: 'p1',
      name: 'SKAS',
      createdAt: '2026-12-06T00:00:00.000Z',
      isExample: false,
      versions: [
        { number: 1, model, editedClauseIds: [], confirmedAt: '2026-12-06T01:00:00.000Z' },
        { number: 2, model, editedClauseIds: ['10'], confirmedAt: '2026-12-06T02:00:00.000Z' },
      ],
      suite,
      runs: [],
      issues: [],
      retests: [result],
      aiLog: [],
      approvals: [],
    };

    function ResultsHost() {
      const play = usePlayAsCitizen(project.id);
      return (
        <ResultsScreen
          project={project}
          result={result}
          onOpenReport={vi.fn()}
          issueHref={(id) => `/projects/p1/issues/${id}`}
          issuesHref="/projects/p1/issues"
          refineHref="/projects/p1/refine"
          canExplore={true}
          onPlayCitizen={play}
        />
      );
    }

    function ExploreEcho() {
      const location = useLocation();
      return <p data-testid="explore-citizen">{playStateOf(location.state) ?? 'none'}</p>;
    }

    const router = createMemoryRouter(
      [
        { path: '/projects/p1/retest', element: <ResultsHost /> },
        { path: '/projects/p1/explore', element: <ExploreEcho /> },
      ],
      { initialEntries: ['/projects/p1/retest'] },
    );
    render(<RouterProvider router={router} />);

    // Transitions tab is active when no clause change diff is supplied; verify DOM order.
    const counts = screen.getByRole('list', { name: 'How the test citizens moved' });
    const chart = screen.getByRole('img', { name: 'How 2 test citizens moved from version 1 to version 2' });
    const impact = screen.getByRole('region', { name: 'Weighted population impact' });
    expect(counts.compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chart.compareDocumentPosition(impact) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // The Can claim now and Still blocked cards say which move they count, so they never read as the chart's box totals.
    expect(within(counts).getByText('Were Blocked in version 1')).toBeInTheDocument();
    expect(within(counts).getByText('Blocked in versions 1 and 2')).toBeInTheDocument();

    // Selecting a band and pressing "Play as this citizen" navigates to Explore with only citizenId in router state.
    await user.click(screen.getByRole('button', { name: '1 test citizen: Blocked to Can claim' }));
    const drawer = screen.getByRole('region', { name: '1 test citizen: Blocked → Can claim' });
    await user.click(within(drawer).getByRole('button', { name: /Play as this citizen/ }));

    expect(await screen.findByTestId('explore-citizen')).toHaveTextContent('H2');
    expect(router.state.location.pathname).toBe('/projects/p1/explore');
    expect(router.state.location.search).toBe('');
  });
});
