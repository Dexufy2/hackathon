import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import type { StepKey, StepState } from '@constants/copy';
import { StepNav } from './StepNav';

const realMatchMedia = window.matchMedia;

/** Simulates a browser reporting prefers-reduced-motion: reduce. */
function stubOsReducedMotion(): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)', media: query, onchange: null, addListener: () => {}, removeListener: () => {},
      addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }),
  });
}

/** Finds one part of a step's marker: its padlock or its state marker. */
function markerPart(part: 'lock' | 'marker', step: StepKey): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-step-${part}="${step}"]`);
}

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: realMatchMedia });
});

const MIDWAY: Record<StepKey, StepState> = {
  prepare: 'done', population: 'done', test: 'done', issues: 'current', refine: 'ready', retest: 'locked', report: 'locked',
};
const NO_PROJECT: Record<StepKey, StepState> = {
  prepare: 'ready', population: 'locked', test: 'locked', issues: 'locked', refine: 'locked', retest: 'locked', report: 'locked',
};

/** Renders the rail inside a router, as the shell does. */
function renderNav(projectId: string | null, states: Record<StepKey, StepState>, current: StepKey = 'issues', loading = false) {
  const nav = (next: Record<StepKey, StepState>) => (
    <MemoryRouter><StepNav projectId={projectId} current={current} states={next} loading={loading} /></MemoryRouter>
  );
  const view = render(nav(states));
  return { ...view, update: (next: Record<StepKey, StepState>) => view.rerender(nav(next)) };
}

describe('StepNav', () => {
  it('lists the seven steps in order inside a Steps navigation', () => {
    renderNav('p1', MIDWAY);
    const nav = screen.getByRole('navigation', { name: 'Steps' });
    const names = within(nav).getAllByRole('listitem').map((item) => item.textContent?.split(/Done|Active|Ready|Locked/)[0]?.trim());
    expect(names).toEqual(['Prepare', 'Population', 'Test', 'Issues', 'Refine', 'Results', 'Report']);
  });

  it('links done, current and ready steps to their screens, with the state word in the link', () => {
    renderNav('p1', MIDWAY);
    expect(screen.getByRole('link', { name: 'Prepare Done' })).toHaveAttribute('href', '/projects/p1/prepare');
    expect(screen.getByRole('link', { name: 'Issues Active' })).toHaveAttribute('href', '/projects/p1/issues');
    expect(screen.getByRole('link', { name: 'Refine Ready' })).toHaveAttribute('href', '/projects/p1/refine');
  });

  it('encodes the project id in every step link', () => {
    renderNav('p 1/x', MIDWAY);
    expect(screen.getByRole('link', { name: 'Prepare Done' })).toHaveAttribute('href', '/projects/p%201%2Fx/prepare');
  });

  it('shows only the step names, with no state words or links, while the project loads', () => {
    renderNav('p1', NO_PROJECT, 'test', true);
    const nav = screen.getByRole('navigation', { name: 'Steps' });
    expect(nav).toHaveAttribute('aria-busy', 'true');
    expect(within(nav).getAllByRole('listitem').map((item) => item.textContent)).toEqual(
      ['Prepare', 'Population', 'Test', 'Issues', 'Refine', 'Results', 'Report'],
    );
    expect(within(nav).queryAllByRole('link')).toHaveLength(0);
    expect(within(nav).queryByText(/Locked/)).not.toBeInTheDocument();
  });

  it('marks only the current step with aria-current="step"', () => {
    renderNav('p1', MIDWAY);
    expect(screen.getByRole('link', { name: 'Issues Active' })).toHaveAttribute('aria-current', 'step');
    const marked = screen.getByRole('navigation').querySelectorAll('[aria-current]');
    expect(marked).toHaveLength(1);
  });

  it('gives no aria-current to a locked step, even when its screen is open', () => {
    renderNav('p1', { ...MIDWAY, issues: 'ready' }, 'retest');
    expect(screen.getByRole('tooltip', { name: 'Locked. Change a clause to unlock' })).toBeInTheDocument();
    expect(screen.getByRole('navigation').querySelectorAll('[aria-current]')).toHaveLength(0);
  });

  it('shows a locked step as compact "Locked" text, not as a link, with what unlocks it as its tooltip', () => {
    renderNav('p1', MIDWAY);
    expect(screen.queryByRole('link', { name: /Results/ })).not.toBeInTheDocument();
    const results = screen.getByText('Results').closest('[tabindex="0"]') as HTMLElement;
    // The stop itself reads only its name and "Locked"; no explanatory line sits under it.
    expect(results).toHaveTextContent(/^Results Locked$/);
    expect(results).toHaveAttribute('title', 'Locked. Change a clause to unlock');
    expect(results).toHaveAccessibleDescription('Locked. Change a clause to unlock');
    // Keyboard users reach the hint too: the locked stop is in the Tab order, and its tooltip is its description.
    results.focus();
    expect(results).toHaveFocus();
  });

  it('links nothing when no project is open, and gives every locked step its unlock tooltip', () => {
    renderNav(null, NO_PROJECT, 'prepare');
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.getAllByText('Locked')).toHaveLength(6);
    for (const line of [
      'Confirm the reading to unlock', 'Choose who to test to unlock', 'Run a test to unlock', 'Find an issue to unlock',
      'Change a clause to unlock',
    ]) {
      expect(screen.getAllByRole('tooltip', { name: `Locked. ${line}` }).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(/^Locked\. /, { selector: ':not([role="tooltip"])' })).not.toBeInTheDocument();
  });

  it('sits on the rail surface, so its focus ring is the rail yellow', () => {
    renderNav('p1', MIDWAY);
    expect(screen.getByRole('navigation')).toHaveAttribute('data-surface', 'rail');
  });

  it('animates nothing on first render', () => {
    renderNav('p1', MIDWAY);
    expect(markerPart('marker', 'refine')?.style.opacity).toBe('');
    expect(markerPart('lock', 'refine')?.style.opacity).toBe('');
  });

  it('cross-fades the padlock to the new marker when a step unlocks', () => {
    const { update } = renderNav('p1', MIDWAY);
    update({ ...MIDWAY, retest: 'ready' });
    expect(Number(markerPart('marker', 'retest')?.style.opacity)).toBeLessThan(1);
    expect(Number(markerPart('lock', 'retest')?.style.opacity)).toBeGreaterThan(0);
    expect(markerPart('marker', 'refine')?.style.opacity).toBe('');
  });

  it('always cross-fades the padlock even when the browser reports prefers-reduced-motion: reduce', () => {
    stubOsReducedMotion();
    const { update } = renderNav('p1', MIDWAY);
    update({ ...MIDWAY, retest: 'ready' });
    expect(Number(markerPart('marker', 'retest')?.style.opacity)).toBeLessThan(1);
    expect(Number(markerPart('lock', 'retest')?.style.opacity)).toBeGreaterThan(0);
  });

  it('shows a numbered preview with no links and no "You are here" on Home', () => {
    render(
      <MemoryRouter>
        <StepNav projectId={null} current="prepare" states={NO_PROJECT} preview />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Steps' });
    expect(within(nav).getByText('Every policy check follows these steps.')).toBeInTheDocument();
    expect(within(nav).queryAllByRole('link')).toHaveLength(0);
    expect(within(nav).queryByText('You are here')).not.toBeInTheDocument();
    expect(nav.querySelectorAll('[aria-current]')).toHaveLength(0);
    expect(within(nav).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Prepare Step 1', 'Population Step 2', 'Test Step 3', 'Issues Step 4', 'Refine Step 5', 'Results Step 6', 'Report Step 7',
    ]);
  });
});
