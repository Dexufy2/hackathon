import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { hasLayout } from '@utils/motionSupport';

gsap.registerPlugin(useGSAP);

// Smooth GSAP content reveal for switching selected issues, affected citizens, or filter lists: skips initial render so
// first load is immediate, always runs at full motion, and clears transform/opacity on completion so sticky elements
// never break.

const REVEAL = { duration: 0.2, fromY: 5, ease: 'power2.out' } as const;

/** Plays a quick opacity + gentle glide reveal on `scope` whenever `revealKey` changes after mount. */
export function useContentReveal(scope: RefObject<HTMLElement | null>, revealKey: string): void {
  const previousKey = useRef(revealKey);

  useGSAP(
    () => {
      if (previousKey.current === revealKey) return;
      previousKey.current = revealKey;
      const target = scope.current;
      if (!target) return;

      const cleanup = hasLayout(target)
        ? { clearProps: 'transform,opacity' }
        : {
            onComplete: () => {
              target.style.removeProperty('transform');
              target.style.removeProperty('opacity');
            },
          };
      gsap.fromTo(
        target,
        { opacity: 0, y: REVEAL.fromY },
        { opacity: 1, y: 0, duration: REVEAL.duration, ease: REVEAL.ease, overwrite: 'auto', ...cleanup },
      );
    },
    { dependencies: [revealKey], scope },
  );
}
