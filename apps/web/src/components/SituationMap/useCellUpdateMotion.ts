import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import type { Outcome } from '@civic/core';
import { motion, motionQueries } from '@constants/theme';

// Motion 1 of the design direction: when a Situation Map cell's count or worst outcome changes, its tint layer fades in
// and the new count fades in. The rendered DOM is already the end state, so GSAP only plays from-tweens on a change:
// nothing moves on first render, a cell animates at most once a second, and reduced motion jumps straight to the end.

interface CellMotionParts {
  scope: RefObject<HTMLElement | null>;
  tint: RefObject<HTMLElement | null>;
  countText: RefObject<HTMLElement | null>;
  count: number;
  worst: Outcome | null;
}

/** Plays the cell-update motion when `count` or `worst` changes after the first render, at most once per second. */
export function useCellUpdateMotion({ scope, tint, countText, count, worst }: CellMotionParts): void {
  const shown = useRef({ count, worst });
  const lastPlayedAt = useRef(Number.NEGATIVE_INFINITY);
  const media = useRef<gsap.MatchMedia | null>(null);

  useGSAP(
    () => {
      const before = shown.current;
      shown.current = { count, worst };
      if (before.count === count && before.worst === worst) return;
      const now = performance.now();
      if (now - lastPlayedAt.current < motion.cellUpdate.minIntervalMs) return;
      lastPlayedAt.current = now;
      media.current?.revert();
      media.current = gsap.matchMedia();
      media.current.add(motionQueries, (context) => {
        playUpdate(tint.current, countText.current, context.conditions?.reduced === true);
      });
    },
    { dependencies: [count, worst], scope },
  );
}

/** Fades the tint layer and the count in from nothing; under reduced motion, sets them straight to their end state. */
function playUpdate(tintLayer: HTMLElement | null, countLayer: HTMLElement | null, reduced: boolean): void {
  const { tintDuration, countDuration, ease } = motion.cellUpdate;
  const layers = [
    { target: tintLayer, duration: tintDuration },
    { target: countLayer, duration: countDuration },
  ];
  for (const { target, duration } of layers) {
    if (!target) continue;
    if (reduced) gsap.set(target, { opacity: 1 });
    else gsap.fromTo(target, { opacity: 0 }, { opacity: 1, duration, ease });
  }
}
