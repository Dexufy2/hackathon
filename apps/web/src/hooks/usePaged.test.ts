import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePaged } from './usePaged';

const ITEMS = Array.from({ length: 23 }, (_, index) => index + 1);

describe('usePaged', () => {
  it('splits the items into pages and moves between them', () => {
    const { result } = renderHook(() => usePaged(ITEMS, 8));
    expect(result.current).toMatchObject({ page: 1, pageCount: 3, first: 1, last: 8, total: 23 });
    act(() => result.current.setPage(3));
    expect(result.current.items).toEqual([17, 18, 19, 20, 21, 22, 23]);
    expect(result.current).toMatchObject({ first: 17, last: 23 });
  });

  it('keeps the page in range when the list shrinks, and starts again when the reset key changes', () => {
    const { result, rerender } = renderHook(({ items, key }) => usePaged(items, 8, key), {
      initialProps: { items: ITEMS, key: 'a' },
    });
    act(() => result.current.setPage(3));
    rerender({ items: ITEMS.slice(0, 10), key: 'a' });
    expect(result.current.page).toBe(2);
    rerender({ items: ITEMS, key: 'b' });
    expect(result.current.page).toBe(1);
  });

  it('reports 0 to 0 for an empty list', () => {
    const { result } = renderHook(() => usePaged([], 8));
    expect(result.current).toMatchObject({ page: 1, pageCount: 1, first: 0, last: 0, total: 0, items: [] });
  });
});
