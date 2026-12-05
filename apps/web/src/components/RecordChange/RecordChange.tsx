import { useRef, type ReactNode, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { motion, motionQueries } from '@constants/theme';
import { canMatchMedia } from '@utils/motionSupport';

// Motion 4 of the design direction: a record changes, such as an issue Marked as fixed, a decision recorded, or a
// question answered. Wrap the part that changes (a status tag, an Undo line) and give it the value it shows: when the
// value changes after the first render, the new content fades in over 160 ms. Nothing moves, nothing plays on first
// render, and reduced motion shows the new content at once.

export interface RecordChangeProps {
  /** What the content shows, such as the issue's status; a change of value plays the fade. */
  value: string | number | boolean;
  children: ReactNode;
  className?: string;
}

/** Wraps a changing record so its new content fades in when `value` changes. */
export function RecordChange({ value, children, className }: RecordChangeProps) {
  const box = useRef<HTMLSpanElement>(null);
  useRecordChangeMotion(box, value);
  return (
    <span ref={box} className={className}>
      {children}
    </span>
  );
}

/** Fades the box in from nothing each time `value` changes after the first render; reduced motion sets it at once. */
function useRecordChangeMotion(box: RefObject<HTMLElement | null>, value: RecordChangeProps['value']): void {
  const shown = useRef(value);
  const media = useRef<gsap.MatchMedia | null>(null);

  useGSAP(
    () => {
      const before = shown.current;
      shown.current = value;
      const target = box.current;
      if (before === value || !target || !canMatchMedia()) return;
      media.current?.revert();
      media.current = gsap.matchMedia();
      media.current.add(motionQueries, (context) => {
        const { duration, ease } = motion.recordChange;
        if (context.conditions?.reduced) gsap.set(target, { opacity: 1 });
        else gsap.fromTo(target, { opacity: 0 }, { opacity: 1, duration, ease });
      });
    },
    { dependencies: [value], scope: box },
  );
}
