import { useState } from 'react';

// One page of a list at a time. The page resets to the first when resetKey changes (a new filter, a new issue), and is
// kept in range when the list shrinks, so a page never shows empty.

export interface Paged<T> {
  /** The items on the current page. */
  items: T[];
  /** The current page, counted from 1. */
  page: number;
  pageCount: number;
  /** The first and last item shown, counted from 1; 0 and 0 for an empty list. */
  first: number;
  last: number;
  total: number;
  setPage: (page: number) => void;
}

/** Splits items into pages of pageSize and tracks which page is shown. */
export function usePaged<T>(items: readonly T[], pageSize: number, resetKey: string = ''): Paged<T> {
  const size = Math.max(1, Math.floor(pageSize));
  const [state, setState] = useState({ page: 1, key: resetKey });
  const wanted = state.key === resetKey ? state.page : 1;
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(Math.max(1, wanted), pageCount);
  const start = (page - 1) * size;
  const shown = items.slice(start, start + size);
  return {
    items: shown,
    page,
    pageCount,
    first: shown.length === 0 ? 0 : start + 1,
    last: start + shown.length,
    total: items.length,
    setPage: (next: number) => setState({ page: next, key: resetKey }),
  };
}
