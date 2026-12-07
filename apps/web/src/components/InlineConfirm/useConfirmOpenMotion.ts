import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion } from '@constants/theme';

gsap.registerPlugin(useGSAP);

// Motion 3 of the design direction: an inline confirmation opens. Its space opens at once; the panel fades in and
// slides down 8 px over 200 ms at full motion. The rendered DOM is already the end state and GSAP only plays a
// from-tween when the panel goes from closed to open, so nothing moves when it first renders.
// The tween is created inside useGSAP's own callback (driven by `open`, not by an event handler), so it already
// belongs to the hook's context and is reverted on unmount; contextSafe is only needed for tweens made in handlers.

/** Plays the open motion on the panel each time `open` turns true after the first render. */
export function useConfirmOpenMotion(panel: RefObject<HTMLElement | null>, open: boolean): void {
  const shown = useRef(open);

  useGSAP(
    () => {
      const wasOpen = shown.current;
      shown.current = open;
      const target = panel.current;
      if (!open || wasOpen || !target) return;

      const { duration, ease, fromY } = motion.confirmOpen;
      gsap.fromTo(target, { opacity: 0, y: fromY }, { opacity: 1, y: 0, duration, ease, overwrite: 'auto' });
    },
    { dependencies: [open], scope: panel },
  );
}
