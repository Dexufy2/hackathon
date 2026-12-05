import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import gsap from 'gsap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { motion, motionQueries } from '@constants/theme';
import type { SituationCell } from '@domain/situation';
import { SituationMap } from './SituationMap';

// jsdom has no matchMedia, and GSAP's matchMedia needs one: answer as a browser with full or reduced motion would.
const realMatchMedia = window.matchMedia;

/** Makes window.matchMedia match only the given motion query. */
function stubMotion(mode: 'full' | 'reduced'): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === motionQueries[mode],
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

/** Finds the tint layer inside a map cell. */
function tintOf(cell: HTMLElement): HTMLElement {
  const tint = cell.querySelector<HTMLElement>('[data-slot="cell-tint"]');
  if (!tint) throw new Error('The cell has no tint layer');
  return tint;
}

const blockedCell: SituationCell = { income: 'below', access: 'none', count: 2, worst: 'blocked', citizenIds: ['a', 'b'] };

/** Draws the map with only the blocked cell, at the given count. */
function mapWithCount(count: number) {
  return <SituationMap cells={[{ ...blockedCell, count }]} onSelect={() => {}} />;
}

/** Finds the blocked cell's tint layer, whatever its count. */
function blockedTint(): HTMLElement {
  return tintOf(screen.getByRole('button', { name: /^Under the income line, No app, no counter/ }));
}

describe('SituationMap', () => {
  beforeEach(() => stubMotion('full'));
  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: realMatchMedia });
    vi.restoreAllMocks();
  });

  it('shows Blocked with an icon and the word, not colour alone', () => {
    render(<SituationMap cells={[{ income: 'below', access: 'none', count: 2, worst: 'blocked', citizenIds: ['a', 'b'] }]} onSelect={() => {}} />);
    const cell = screen.getByRole('button', { name: /Under the income line, No app, no counter: 2 citizens, Blocked/ });
    expect(cell).toBeInTheDocument();
  });

  it('always draws all 12 situations, with row and column headers in plain words', () => {
    render(<SituationMap cells={[blockedCell]} onSelect={() => {}} />);
    expect(screen.getAllByRole('button')).toHaveLength(12);
    for (const header of ['Under the income line', 'At the line', 'Over the line', 'App works', 'No app, counter nearby', 'No app, no counter', 'Access unknown']) {
      expect(screen.getByText(header)).toBeInTheDocument();
    }
  });

  it('says "Not tested yet" for a missing cell and for an empty one', () => {
    const empty: SituationCell = { income: 'at', access: 'app', count: 0, worst: null, citizenIds: [] };
    render(<SituationMap cells={[blockedCell, empty]} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: 'Over the line, Access unknown: Not tested yet' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'At the line, App works: Not tested yet' })).toBeInTheDocument();
    expect(screen.getAllByText('Not tested yet')).toHaveLength(11);
  });

  it('shows the count and the worst outcome as icon plus word, and says "1 citizen" for one', () => {
    const one: SituationCell = { income: 'above', access: 'app', count: 1, worst: 'route_open', citizenIds: ['c'] };
    render(<SituationMap cells={[one]} onSelect={() => {}} />);
    const cell = screen.getByRole('button', { name: 'Over the line, App works: 1 citizen, Can claim' });
    expect(cell).toHaveTextContent('1');
    expect(cell).toHaveTextContent('Can claim');
    expect(cell.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows Unknown with its dashed sign, so the cue holds without colour', () => {
    const unsure: SituationCell = { income: 'at', access: 'unknown', count: 1, worst: 'unknown', citizenIds: ['d'] };
    render(<SituationMap cells={[unsure]} onSelect={() => {}} />);
    const cell = screen.getByRole('button', { name: 'At the line, Access unknown: 1 citizen, Unknown' });
    expect(cell.querySelector('svg circle[stroke-dasharray]')).not.toBeNull();
  });

  it('hands the chosen cell to onSelect and marks the selected one as pressed', async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<SituationMap cells={[blockedCell]} onSelect={onSelect} selected={{ income: 'below', access: 'none' }} />);
    const cell = screen.getByRole('button', { name: /No app, no counter: 2 citizens/ });
    expect(cell).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Under the income line, App works/ })).toHaveAttribute('aria-pressed', 'false');
    await user.click(cell);
    expect(onSelect).toHaveBeenCalledWith(blockedCell);
  });

  it('moves between cells with the arrow keys, and Tab still reaches every cell', async () => {
    const user = userEvent.setup();
    render(<SituationMap cells={[blockedCell]} onSelect={() => {}} />);
    const first = screen.getByRole('button', { name: /^Under the income line, App works/ });
    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: /^Under the income line, No app, counter nearby/ })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: /^At the line, No app, counter nearby/ })).toHaveFocus();
    for (const cell of screen.getAllByRole('button')) expect(cell).not.toHaveAttribute('tabindex', '-1');
  });

  it('does not animate on first render', () => {
    render(<SituationMap cells={[blockedCell]} onSelect={() => {}} />);
    const cell = screen.getByRole('button', { name: /No app, no counter: 2 citizens/ });
    expect(tintOf(cell).style.opacity).toBe('');
  });

  it('fades the tint in from nothing when a cell changes', () => {
    const { rerender } = render(mapWithCount(2));
    rerender(mapWithCount(3));
    expect(screen.getByRole('button', { name: /No app, no counter: 3 citizens, Blocked/ })).toBeInTheDocument();
    expect(blockedTint().style.opacity).toBe('0');
  });

  it('jumps straight to the end state under reduced motion', () => {
    stubMotion('reduced');
    const { rerender } = render(mapWithCount(2));
    rerender(mapWithCount(3));
    expect(blockedTint().style.opacity).toBe('1');
  });

  it('plays at most once a second; a change inside that second shows at once, without motion', () => {
    let elapsed = 0;
    const realNow = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => realNow() + elapsed);
    const { rerender } = render(mapWithCount(2));
    rerender(mapWithCount(3));
    for (const tween of gsap.getTweensOf(blockedTint())) tween.progress(1);
    expect(blockedTint().style.opacity).toBe('1');
    rerender(mapWithCount(4));
    expect(screen.getByRole('button', { name: /No app, no counter: 4 citizens/ })).toBeInTheDocument();
    expect(blockedTint().style.opacity).toBe('1');
    elapsed += motion.cellUpdate.minIntervalMs;
    rerender(mapWithCount(5));
    expect(blockedTint().style.opacity).toBe('0');
  });
});
