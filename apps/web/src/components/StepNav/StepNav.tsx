import { useRef } from 'react';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { Link } from 'react-router';
import { shellWords, stepNames, stepOrder, stepStateWords, stepUnlockLines, type StepKey, type StepState } from '@constants/copy';
import { cn } from '@utils/cn';
import { useStepUnlockMotion } from './useStepUnlockMotion';

// The step rail: the seven steps as stops on a vertical line. Each stop shows its state twice, as a marker shape and
// as a word, so it never rests on colour. Done, current and ready steps link to their screens; a locked step is plain
// text with the one line that unlocks it. `current` is the step on screen: it gets aria-current="step" unless locked.
// A step that unlocks while the rail is on screen cross-fades its padlock away. While the project is still loading,
// the steps show as plain names with a quiet dot, since their states aren't known yet.

export interface StepNavProps {
  projectId: string | null;
  current: StepKey;
  states: Record<StepKey, StepState>;
  /** True while the project loads: names only, no state words, no links. */
  loading?: boolean;
}

interface StepItemProps { step: StepKey; state: StepState; href: string | null; isOnScreen: boolean; isLast: boolean }

/** Shows the seven steps in order, each with its state; with no project open nothing links. */
export function StepNav({ projectId, current, states, loading = false }: StepNavProps) {
  const scope = useRef<HTMLElement>(null);
  useStepUnlockMotion(scope, states);
  return (
    <nav ref={scope} aria-label={shellWords.steps} aria-busy={loading || undefined} data-surface="rail">
      <ol className="flex flex-wrap gap-x-5 gap-y-2 rail:block">
        {stepOrder.map((step, index) => {
          const isLast = index === stepOrder.length - 1;
          if (loading) return <PendingItem key={step} step={step} isLast={isLast} />;
          return (
            <StepItem
              key={step}
              step={step}
              state={states[step]}
              href={projectId !== null && states[step] !== 'locked' ? stepPath(projectId, step) : null}
              isOnScreen={step === current}
              isLast={isLast}
            />
          );
        })}
      </ol>
    </nav>
  );
}

/** Builds a step's screen path with the project id encoded, as the API paths are. */
function stepPath(projectId: string, step: StepKey): string {
  return `/projects/${encodeURIComponent(projectId)}/${step}`;
}

/** Joins a stop's classes: room for the marker, and the rail line down to the next stop unless it is the last. */
function stopClasses(isLast: boolean): string {
  return cn(
    'relative pl-8 rail:min-h-13 rail:pl-9',
    !isLast && "rail:after:absolute rail:after:top-[26px] rail:after:bottom-0.5 rail:after:left-[11px] rail:after:w-0.5 rail:after:bg-rail-line rail:after:content-['']",
  );
}

/** Shows one stop while the project loads: a quiet dot and the step's name, with no state yet. */
function PendingItem({ step, isLast }: { step: StepKey; isLast: boolean }) {
  return (
    <li className={stopClasses(isLast)}>
      <span aria-hidden="true" className="absolute top-0.5 left-0 grid size-6 place-items-center">
        <span className="size-2 rounded-full bg-rail-soft" />
      </span>
      <span className="block py-[3px] leading-[22px] font-semibold text-rail-soft">{stepNames[step]}</span>
    </li>
  );
}

/** Shows one stop: its marker, then its name and state word as a link, or as plain text when there is nowhere to go. */
function StepItem({ step, state, href, isOnScreen, isLast }: StepItemProps) {
  const isCurrent = state === 'current';
  const label = (
    <>
      {stepNames[step]}{' '}
      <span className={isCurrent ? 'block text-caption font-normal text-ink-muted' : 'block text-caption font-normal text-rail-soft'}>
        {stateLine(step, state)}
      </span>
    </>
  );
  return (
    <li className={stopClasses(isLast)}>
      <StepMarker step={step} state={state} />
      {href === null ? (
        <span className="block py-[3px] leading-[22px] font-semibold text-white">{label}</span>
      ) : (
        <Link
          to={href}
          aria-current={isOnScreen ? 'step' : undefined}
          className={cn(
            'block rounded-control py-[3px] leading-[22px] font-semibold text-white no-underline underline-offset-3 hover:underline',
            isCurrent && '-ml-2.5 bg-white px-2.5 text-signboard hover:no-underline',
          )}
        >
          {label}
        </Link>
      )}
    </li>
  );
}

/** Draws a stop's marker: a tick when done, an arrow when current, an open circle when ready, a padlock when locked. */
function StepMarker({ step, state }: { step: StepKey; state: StepState }) {
  return (
    <span aria-hidden="true" className="absolute top-0.5 left-0 size-6">
      {/* The padlock is always drawn and hidden once unlocked, so an unlock can cross-fade from it. */}
      <span data-step-lock={step} className={cn('absolute inset-0 grid place-items-center text-rail-soft', state !== 'locked' && 'opacity-0')}>
        <Lock className="size-3.5" strokeWidth={2.5} />
      </span>
      {state !== 'locked' && (
        <span
          data-step-marker={step}
          className={cn(
            'absolute inset-0 grid place-items-center rounded-full',
            state === 'done' && 'bg-white text-signboard',
            state === 'current' && 'bg-white text-signboard ring-3 ring-rail-line',
            state === 'ready' && 'border-2 border-rail-soft bg-signboard',
          )}
        >
          {state === 'done' && <Check className="size-3.5" strokeWidth={3} />}
          {state === 'current' && <ArrowRight className="size-3.5" strokeWidth={3} />}
        </span>
      )}
    </span>
  );
}

/** Writes the word under a step's name; a locked step adds the line that unlocks it, as in "Locked. Run a test to unlock". */
function stateLine(step: StepKey, state: StepState): string {
  if (state !== 'locked' || step === 'prepare') return stepStateWords[state];
  return `${stepStateWords.locked}. ${stepUnlockLines[step]}`;
}
