import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { stepOrder, type StepKey, type StepState } from '@constants/copy';
import { motion, motionQueries } from '@constants/theme';

// Motion 5 of the design direction: when a step unlocks, its padlock cross-fades to the new marker over 200 ms. The
// rendered DOM is already the end state, so GSAP only plays from-tweens on a change: nothing moves on first render,
// and reduced motion jumps straight to the end.

/** Plays the unlock cross-fade for each step that was locked on the last render and is not locked now. */
export function useStepUnlockMotion(scope: RefObject<HTMLElement | null>, states: Record<StepKey, StepState>): void {
  const shown = useRef(states);
  const media = useRef<gsap.MatchMedia | null>(null);

  useGSAP(
    () => {
      const before = shown.current;
      shown.current = states;
      const unlocked = stepOrder.filter((step) => before[step] === 'locked' && states[step] !== 'locked');
      if (unlocked.length === 0) return;
      media.current?.revert();
      media.current = gsap.matchMedia();
      media.current.add(motionQueries, (context) => {
        for (const step of unlocked) playUnlock(step, context.conditions?.reduced === true);
      });
    },
    { dependencies: [states], scope },
  );
}

/** Fades a step's padlock out and its new marker in; under reduced motion, sets both straight to their end state. */
function playUnlock(step: StepKey, reduced: boolean): void {
  const lock = `[data-step-lock="${step}"]`;
  const marker = `[data-step-marker="${step}"]`;
  if (reduced) {
    gsap.set(lock, { opacity: 0 });
    gsap.set(marker, { opacity: 1 });
    return;
  }
  const { duration, ease } = motion.stepUnlock;
  gsap.fromTo(lock, { opacity: 1 }, { opacity: 0, duration, ease });
  gsap.fromTo(marker, { opacity: 0 }, { opacity: 1, duration, ease });
}
