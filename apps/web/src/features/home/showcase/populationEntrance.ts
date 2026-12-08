import type { CSSProperties, RefObject } from 'react';

// Page 01's one entrance, about two seconds, then a still page that moves only when someone acts on it:
//   0–400 ms     headline and data foundation      400–900 ms   streams converge on the engine
//   900–1400 ms  the engine comes on                1400–2000 ms the population emerges and the count reaches 10,000
// The CSS parts read their start from --pe-delay (populationExhibition.css); the count and the canvas read this clock.
// With reduced motion the clock starts in the past, so both open complete.

export const POPULATION_AT = 1400;
export const POPULATION_FOR = 600;

/** Starts the shared clock on first use and returns when the population starts to emerge (performance.now time). */
export function startClock(clock: RefObject<number | null>): number {
  if (clock.current === null) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    clock.current = performance.now() + (reduced ? -(POPULATION_AT + POPULATION_FOR) : POPULATION_AT);
  }
  return clock.current;
}

/** How far the emergence has run at `now`, eased out: 0 before it starts, 1 once done. */
export function emergence(now: number, start: number): number {
  const t = Math.min(1, Math.max(0, (now - start) / POPULATION_FOR));
  return 1 - (1 - t) ** 4;
}

/** The inline style that sets when a CSS entrance part starts, in ms after the page opens. */
export function delay(ms: number): CSSProperties {
  return { '--pe-delay': `${ms}ms` } as CSSProperties;
}
