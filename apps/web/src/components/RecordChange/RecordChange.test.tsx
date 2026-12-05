import { render, screen } from '@testing-library/react';
import gsap from 'gsap';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { motionQueries } from '@constants/theme';
import { RecordChange } from './RecordChange';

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

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: realMatchMedia });
  vi.restoreAllMocks();
});

describe('RecordChange', () => {
  it('shows its content without motion on first render', () => {
    stubMotion('full');
    const fromTo = vi.spyOn(gsap, 'fromTo');
    render(<RecordChange value="new">New</RecordChange>);
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(fromTo).not.toHaveBeenCalled();
  });

  it('fades the new record in over 160 ms when its value changes, without moving it', () => {
    stubMotion('full');
    const fromTo = vi.spyOn(gsap, 'fromTo');
    const { rerender } = render(<RecordChange value="new">New</RecordChange>);
    rerender(<RecordChange value="fixed">Fixed</RecordChange>);
    const box = screen.getByText('Fixed');
    expect(fromTo).toHaveBeenCalledWith(box, { opacity: 0 }, expect.objectContaining({ opacity: 1, duration: 0.16, ease: 'power2.out' }));
  });

  it('jumps straight to the end state under reduced motion', () => {
    stubMotion('reduced');
    const fromTo = vi.spyOn(gsap, 'fromTo');
    const set = vi.spyOn(gsap, 'set');
    const { rerender } = render(<RecordChange value="new">New</RecordChange>);
    rerender(<RecordChange value="fixed">Fixed</RecordChange>);
    expect(fromTo).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledWith(screen.getByText('Fixed'), expect.objectContaining({ opacity: 1 }));
  });
});
