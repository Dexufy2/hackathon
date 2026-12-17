import { motionQueries } from '@constants/theme';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import type { RefObject } from 'react';

/** Reveal the card once without moving the surrounding town or controls. */
export function useCardMotion(ref: RefObject<HTMLElement | null>) {
  useGSAP(() => {
    if (!ref.current || window.matchMedia?.(motionQueries.reduced).matches) return;
    gsap.from(ref.current, { y: 9, opacity: 0.65, duration: 0.22, ease: 'power3.out', clearProps: 'transform,opacity' });
  }, { scope: ref });
}
