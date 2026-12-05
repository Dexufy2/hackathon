import type { RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion, motionQueries } from '@constants/theme';
import { canMatchMedia } from '@utils/motionSupport';

// Motion 2 of the design direction on Retest's table: the road reopening. For the first 8 rows, the arrow between the
// before and after outcomes draws from left to right, then the after outcome fades in, each row 60 ms after the last.
// It plays once, when the table opens on a retest the officer has just run (`play`), never when a saved retest is simply
// opened. Under reduced motion everything is set to its end state at once, and the rows keep a static label instead.

/** Plays the route-reopen motion once on the scope's [data-motion-row] rows when play is true at mount. */
export function useRouteReopenMotion(scope: RefObject<HTMLElement | null>, play: boolean): void {
  useGSAP(
    () => {
      const root = scope.current;
      if (!play || !root || !canMatchMedia()) return;
      const { maxAnimatedRows, lineDuration, lineEase, tagDuration, tagEase, rowStagger, closureDuration } = motion.routeReopen;
      const rows = Array.from(root.querySelectorAll('[data-motion-row]')).slice(0, maxAnimatedRows);
      const arrows = rows.flatMap((row) => Array.from(row.querySelectorAll('[data-slot="move-arrow"]')));
      const afters = rows.flatMap((row) => Array.from(row.querySelectorAll('[data-slot="after-outcome"]')));
      if (rows.length === 0) return;
      gsap.matchMedia().add(motionQueries, (context) => {
        if (context.conditions?.reduced) {
          gsap.set(arrows, { scaleX: 1 });
          gsap.set(afters, { opacity: 1 });
          return;
        }
        gsap.fromTo(arrows, { scaleX: 0 }, { scaleX: 1, transformOrigin: 'left center', duration: lineDuration, ease: lineEase, stagger: rowStagger });
        gsap.fromTo(afters, { opacity: 0 }, { opacity: 1, duration: tagDuration, ease: tagEase, stagger: rowStagger, delay: closureDuration });
      });
    },
    { dependencies: [play], scope },
  );
}

/** Says whether the officer asked for reduced motion; false where the page can't tell (jsdom). */
export function prefersReducedMotion(): boolean {
  return canMatchMedia() && window.matchMedia(motionQueries.reduced).matches;
}
