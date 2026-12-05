import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion, motionQueries } from '@constants/theme';
import { canMatchMedia } from '@utils/motionSupport';

// Motion 3 of the design direction: an inline confirmation opens. Its space opens at once; the panel fades in and
// slides down 8 px over 200 ms. The rendered DOM is already the end state and GSAP only plays a from-tween when the
// panel goes from closed to open, so nothing moves when it first renders, and reduced motion jumps to the end.
// The tween is created inside useGSAP's own callback (driven by `open`, not by an event handler), so it already
// belongs to the hook's context and is reverted on unmount; contextSafe is only needed for tweens made in handlers.

/** Plays the open motion on the panel each time `open` turns true after the first render. */
export function useConfirmOpenMotion(panel: RefObject<HTMLElement | null>, open: boolean): void {
  const shown = useRef(open);
  const media = useRef<gsap.MatchMedia | null>(null);

  useGSAP(
    () => {
      const wasOpen = shown.current;
      shown.current = open;
      const target = panel.current;
      if (!open || wasOpen || !target || !canMatchMedia()) return;
      media.current?.revert();
      media.current = gsap.matchMedia();
      media.current.add(motionQueries, (context) => playOpen(target, context.conditions?.reduced === true));
    },
    { dependencies: [open], scope: panel },
  );
}

/** Fades and slides the panel in from 8 px above; under reduced motion, sets it straight to its end state. */
function playOpen(target: HTMLElement, reduced: boolean): void {
  if (reduced) {
    gsap.set(target, { opacity: 1, y: 0 });
    return;
  }
  const { duration, ease, fromY } = motion.confirmOpen;
  gsap.fromTo(target, { opacity: 0, y: fromY }, { opacity: 1, y: 0, duration, ease });
}
