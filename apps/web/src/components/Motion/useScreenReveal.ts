import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion } from '@constants/theme';
import { hasLayout } from '@utils/motionSupport';

gsap.registerPlugin(useGSAP);

// Subtle route-change settle for workspace screens: runs at full motion whenever `revealKey` changes after mount so
// initial page loads stay instantaneous, and clears inline transform/opacity on completion so sticky descendants
// inside the workspace are never affected by a lingering transform.

/** Plays a short opacity + vertical settle when `revealKey` changes after mount. */
export function useScreenReveal(scope: RefObject<HTMLElement | null>, revealKey: string): void {
  const previousKey = useRef(revealKey);

  useGSAP(
    () => {
      if (previousKey.current === revealKey) return;
      previousKey.current = revealKey;
      const target = scope.current;
      if (!target) return;

      const { duration, fromY, ease } = motion.screenEnter;
      const cleanup = hasLayout(target)
        ? { clearProps: 'transform,opacity' }
        : {
            onComplete: () => {
              target.style.removeProperty('transform');
              target.style.removeProperty('opacity');
            },
          };
      gsap.fromTo(target, { opacity: 0, y: fromY }, { opacity: 1, y: 0, duration, ease, overwrite: 'auto', ...cleanup });
    },
    { dependencies: [revealKey], scope },
  );
}
