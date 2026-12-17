import { useRef, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { railStepOrder, type RailStepKey, type StepKey, type StepState } from '@constants/copy';
import { motion } from '@constants/theme';

gsap.registerPlugin(useGSAP);

// Motion 5 of the design direction: when a step unlocks, its padlock cross-fades to the new marker over 200 ms at full
// motion. The rendered DOM is already the end state, so GSAP only plays from-tweens on a change and nothing moves on
// first render.

/** Plays the unlock cross-fade for each step that was locked on the last render and is not locked now. */
export function useStepUnlockMotion(
  scope: RefObject<HTMLElement | null>,
  states: Record<StepKey, StepState> & Partial<Record<RailStepKey, StepState>>,
): void {
  const shown = useRef(states);

  useGSAP(
    () => {
      const before = shown.current;
      shown.current = states;
      const unlocked = railStepOrder.filter((step) => before[step] === 'locked' && states[step] !== undefined && states[step] !== 'locked');
      if (unlocked.length === 0) return;

      for (const step of unlocked) playUnlock(step);
    },
    { dependencies: [states], scope },
  );
}

/** Fades a step's padlock out and its new marker in at full motion. */
function playUnlock(step: RailStepKey): void {
  const { duration, ease } = motion.stepUnlock;
  gsap.fromTo(`[data-step-lock="${step}"]`, { opacity: 1 }, { opacity: 0, duration, ease, overwrite: 'auto' });
  gsap.fromTo(`[data-step-marker="${step}"]`, { opacity: 0 }, { opacity: 1, duration, ease, overwrite: 'auto' });
}
