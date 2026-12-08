import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

// Scoped GSAP transition hooks for the Refine workbench. Runs in full motion and clears transform and opacity when
// finished so sticky positioning and focus outlines are never disturbed.

interface RevealMotionOptions {
  /** Starting vertical offset in pixels; negative glides down, positive settles up. */
  fromY?: number;
  /** Duration in seconds. */
  duration?: number;
  /** Skip playing on initial mount and only animate subsequent key changes. */
  skipInitial?: boolean;
}

/** Plays a subtle fade-and-settle entrance on the target node whenever triggerKey changes. */
export function useRevealMotion(
  targetRef: RefObject<HTMLElement | null>,
  triggerKey: string | number | boolean,
  options: RevealMotionOptions = {},
): void {
  const { fromY = 8, duration = 0.22, skipInitial = false } = options;
  const didMount = useRef(false);

  useGSAP(
    () => {
      if (skipInitial && !didMount.current) {
        didMount.current = true;
        return;
      }
      didMount.current = true;
      const node = targetRef.current;
      if (!node) return;

      gsap.fromTo(
        node,
        { opacity: 0, y: fromY },
        {
          opacity: 1,
          y: 0,
          duration,
          ease: 'power2.out',
          onComplete: () => {
            node.style.removeProperty('transform');
            node.style.removeProperty('translate');
            node.style.removeProperty('rotate');
            node.style.removeProperty('scale');
            node.style.removeProperty('opacity');
          },
        },
      );
    },
    { dependencies: [triggerKey], scope: targetRef },
  );
}
