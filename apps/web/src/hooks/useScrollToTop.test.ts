import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useScrollToTop } from './useScrollToTop';

const TOP = { top: 0, left: 0, behavior: 'instant' };

beforeEach(() => {
  vi.spyOn(window, 'scrollTo');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useScrollToTop', () => {
  it('scrolls the window to the top on mount, without animating', () => {
    renderHook(() => useScrollToTop('prepare'));
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith(TOP);
  });

  it('scrolls again when the key changes, and not on a re-render with the same key', () => {
    const { rerender } = renderHook(({ step }) => useScrollToTop(step), { initialProps: { step: 'prepare' } });
    rerender({ step: 'prepare' });
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    rerender({ step: 'population' });
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
    expect(window.scrollTo).toHaveBeenLastCalledWith(TOP);
  });
});
