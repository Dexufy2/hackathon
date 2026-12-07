import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

// Smooth GSAP panel reveal for switching between Test screen tabs: skips initial mount so first render is instant,
// and clears transform/opacity on completion so sticky elements stay intact.

const PANEL_MOTION = { duration: 0.22, fromY: 6, ease: 'power2.out' } as const;

/** Fades and gently glides a panel container when `viewKey` changes after mount. */
export function usePanelTransition(scope: RefObject<HTMLElement | null>, viewKey: string): void {
  const previousKey = useRef(viewKey);

  useGSAP(
    () => {
      if (previousKey.current === viewKey) return;
      previousKey.current = viewKey;
      const target = scope.current;
      if (!target) return;

      gsap.fromTo(
        target,
        { opacity: 0, y: PANEL_MOTION.fromY },
        {
          opacity: 1,
          y: 0,
          duration: PANEL_MOTION.duration,
          ease: PANEL_MOTION.ease,
          onComplete: () => {
            target.style.removeProperty('transform');
            target.style.removeProperty('translate');
            target.style.removeProperty('rotate');
            target.style.removeProperty('scale');
            target.style.removeProperty('opacity');
          },
        },
      );
    },
    { dependencies: [viewKey], scope },
  );
}
