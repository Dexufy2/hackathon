import { render, screen } from '@testing-library/react';
import gsap from 'gsap';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecordChange } from './RecordChange';

const realMatchMedia = window.matchMedia;

/** Simulates a browser reporting prefers-reduced-motion: reduce. */
function stubOsReducedMotion(): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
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
    const fromTo = vi.spyOn(gsap, 'fromTo');
    render(<RecordChange value="new">New</RecordChange>);
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(fromTo).not.toHaveBeenCalled();
  });

  it('fades the new record in over 160 ms when its value changes, without moving it', () => {
    const fromTo = vi.spyOn(gsap, 'fromTo');
    const { rerender } = render(<RecordChange value="new">New</RecordChange>);
    rerender(<RecordChange value="fixed">Fixed</RecordChange>);
    const box = screen.getByText('Fixed');
    expect(fromTo).toHaveBeenCalledWith(box, { opacity: 0 }, expect.objectContaining({ opacity: 1, duration: 0.16, ease: 'power2.out' }));
  });

  it('always plays full motion even when the browser reports prefers-reduced-motion: reduce', () => {
    stubOsReducedMotion();
    const fromTo = vi.spyOn(gsap, 'fromTo');
    const { rerender } = render(<RecordChange value="new">New</RecordChange>);
    rerender(<RecordChange value="fixed">Fixed</RecordChange>);
    const box = screen.getByText('Fixed');
    expect(fromTo).toHaveBeenCalledWith(box, { opacity: 0 }, expect.objectContaining({ opacity: 1, duration: 0.16, ease: 'power2.out' }));
  });
});
