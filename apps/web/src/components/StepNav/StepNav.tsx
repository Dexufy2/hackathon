import { useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { Link } from 'react-router';
import {
  railStepOrder, shellWords, stepLockedHint, stepNames, stepOrder, stepPreviewWords, stepStateWords, stepUnlockLines, type RailStepKey,
  type StepKey, type StepState,
} from '@constants/copy';
import { cn } from '@utils/cn';
import { useStepUnlockMotion } from './useStepUnlockMotion';

// The step rail: the seven steps, then Explore (step 8) once a project is open, as stops on a vertical line on desktop, and a clean wrapping horizontal strip on
// narrower viewports. Each stop shows its state twice, as a marker shape and as a word, so it never rests on colour.
// Done, current and ready steps link to their screens. A locked step is plain text with one compact word, "Locked";
// what unlocks it is a tooltip on hover and keyboard focus (and its description for screen readers), so the rail
// carries no stacked explanatory lines. On Home, where no policy check is open, the rail is a quiet preview of the
// journey: numbered names, no state words, no links and no step marked "Active", seven steps only.
// Explore draws exactly as steps 1 to 7 do; a states table that leaves it out (as tests do) leaves it off the rail. Keyboard focus draws the rail's
// yellow ring at once (RAIL_FOCUS): the links fade their colours on hover but never their outline, so the ring is never
// caught as the page's dark blue on the dark-blue rail. On a short window (under 54rem tall) the stops close up to their
// own height, so with the signed-in card the whole rail, Sign out included, fits a 1366x768 window without scrolling;
// the items, their order and colours stay as they are. A locked step's hint opens beside the rail, never over a step.

export interface StepNavProps {
  projectId: string | null;
  current: RailStepKey;
  /** Each stop's state; Explore shows only when the table names it. */
  states: RailStepStates;
  /** True while the project loads: names only, no state words, no links. */
  loading?: boolean;
  /** True on Home: every step shows as a numbered preview, none current and none linked. */
  preview?: boolean;
}

/** The seven steps' states, and Explore's when the rail shows it. */
export type RailStepStates = Record<StepKey, StepState> & Partial<Record<RailStepKey, StepState>>;

interface StepItemProps { step: RailStepKey; state: StepState; href: string | null; isOnScreen: boolean; isLast: boolean }

/** Shows the steps in order, each with its state; with no project open nothing links. */
export function StepNav({ projectId, current, states, loading = false, preview = false }: StepNavProps) {
  const scope = useRef<HTMLElement>(null);
  useStepUnlockMotion(scope, states);
  const stops: readonly RailStepKey[] = preview ? stepOrder : railStepOrder.filter((step) => states[step] !== undefined);
  return (
    <nav ref={scope} aria-label={shellWords.steps} aria-busy={loading || undefined} data-surface="rail" data-step-rail="">
      {preview && <p className="mb-3 text-meta text-rail-soft rail:mb-4">{stepPreviewWords.lead}</p>}
      <ol className="flex flex-wrap gap-x-4 gap-y-2.5 rail:block rail:space-y-1 rail:[@media(max-height:54rem)]:space-y-0">
        {stops.map((step, index) => {
          const isLast = index === stops.length - 1;
          const state = states[step] ?? 'locked';
          if (preview) return <PreviewItem key={step} step={step} number={index + 1} isLast={isLast} />;
          if (loading) return <PendingItem key={step} step={step} isLast={isLast} />;
          return (
            <StepItem
              key={step}
              step={step}
              state={state}
              href={projectId !== null && state !== 'locked' ? stepPath(projectId, step) : null}
              isOnScreen={step === current}
              isLast={isLast}
            />
          );
        })}
      </ol>
    </nav>
  );
}

/** The rail's keyboard focus ring: yellow, shown only on keyboard focus, with only text and fill colours fading. */
const RAIL_FOCUS = 'transition-[color,background-color,text-decoration-color] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rail-focus';

/** Builds a step's screen path with the project id encoded, as the API paths are. */
function stepPath(projectId: string, step: RailStepKey): string {
  return `/projects/${encodeURIComponent(projectId)}/${step}`;
}

/** Joins a stop's classes: room for the marker, and the rail line down to the next stop unless it is the last. */
function stopClasses(isLast: boolean): string {
  return cn(
    'relative pl-8 rail:min-h-[3.5rem] rail:pl-9 rail:[@media(max-height:54rem)]:min-h-[3.125rem]',
    !isLast && "rail:after:absolute rail:after:top-[30px] rail:after:-bottom-1 rail:after:left-[11px] rail:after:w-0.5 rail:after:bg-rail-line rail:after:content-['']",
  );
}

/** Shows one stop while the project loads: a quiet dot and the step's name, with no state yet. */
function PendingItem({ step, isLast }: { step: RailStepKey; isLast: boolean }) {
  return (
    <li className={stopClasses(isLast)}>
      <span aria-hidden="true" className="absolute top-1.5 left-0 grid size-6 place-items-center">
        <span className="size-2 rounded-full bg-rail-soft" />
      </span>
      <span className="block py-1.5 leading-[22px] font-semibold text-rail-soft">{stepNames[step]}</span>
    </li>
  );
}

/** Shows one stop of the Home preview: an open ring, the step's name and its number, with nowhere to go yet. */
function PreviewItem({ step, number, isLast }: { step: RailStepKey; number: number; isLast: boolean }) {
  return (
    <li className={stopClasses(isLast)}>
      <span aria-hidden="true" className="absolute top-1.5 left-0 grid size-6 place-items-center">
        <span className="size-3 rounded-full border-2 border-rail-soft bg-signboard" />
      </span>
      <span className="block py-1.5 leading-[22px] font-semibold text-white/85">
        {stepNames[step]}{' '}
        <span className="block text-caption leading-4 font-normal text-rail-soft">{stepPreviewWords.stepNumber(number)}</span>
      </span>
    </li>
  );
}

/** Shows one stop: its marker, then its name and state word as a link, or as plain text when there is nowhere to go. */
function StepItem({ step, state, href, isOnScreen, isLast }: StepItemProps) {
  const isCurrent = state === 'current';
  const hint = lockHint(step, state);
  const label = (
    <>
      {stepNames[step]}{' '}
      <span className={cn('block text-caption leading-4 font-normal', isCurrent ? 'text-white/85' : 'text-rail-soft')}>
        {stepStateWords[state]}
      </span>
    </>
  );
  return (
    <li className={stopClasses(isLast)}>
      <StepMarker step={step} state={state} />
      {href === null ? (
        hint ? <LockedLabel step={step} hint={hint}>{label}</LockedLabel> : (
          <span className="block rounded-control py-1.5 leading-[22px] font-semibold text-white">{label}</span>
        )
      ) : (
        <Link
          to={href}
          aria-current={isOnScreen ? 'step' : undefined}
          className={cn(
            'block rounded-control px-2.5 py-1.5 -ml-2.5 leading-[22px] font-semibold text-white no-underline',
            RAIL_FOCUS,
            isCurrent
              ? 'bg-white/[0.14] ring-1 ring-white/25 ring-inset hover:bg-white/[0.18]'
              : 'hover:bg-rail-hover hover:underline hover:underline-offset-3',
          )}
        >
          {label}
        </Link>
      )}
    </li>
  );
}

/**
 * A locked step's name and "Locked", reachable by keyboard, with what unlocks it as a tooltip shown on hover and focus.
 * The tooltip is the label's description, so a screen reader hears "Population Locked" then "Locked. Confirm the
 * reading to unlock"; title gives the same words to pointer users whose browser shows native tooltips. The drawn
 * tooltip shows on the desktop rail only, so it never pushes the narrow top band sideways. It opens just past the
 * rail's right edge, level with the step, so it never covers the step below; it is fixed to the window because the
 * rail scrolls, and a scrolling box would clip anything that reaches past its edge.
 */
function LockedLabel({ step, hint, children }: { step: RailStepKey; hint: string; children: ReactNode }) {
  const tipId = `step-lock-hint-${step}`;
  const [spot, setSpot] = useState<{ top: number; left: number } | null>(null);
  const show = (event: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
    const label = event.currentTarget.getBoundingClientRect();
    const rail = event.currentTarget.closest('aside')?.getBoundingClientRect();
    setSpot({ top: label.top + label.height / 2, left: (rail?.right ?? label.right) + 8 });
  };
  const hide = () => setSpot(null);
  return (
    <span className="relative block" onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide}>
      <span
        tabIndex={0}
        title={hint}
        aria-describedby={tipId}
        className={cn('block cursor-default rounded-control px-2.5 py-1.5 -ml-2.5 leading-[22px] font-semibold text-white/80 hover:bg-white/[0.06]', RAIL_FOCUS)}
      >
        {children}
      </span>
      <span
        id={tipId}
        role="tooltip"
        style={spot ?? undefined}
        className={cn(
          'pointer-events-none fixed z-50 hidden w-max max-w-64 -translate-y-1/2 rounded-control bg-ink px-2.5 py-1.5 text-caption leading-4 font-normal text-white shadow-overlay',
          spot && 'rail:block',
        )}
      >
        {hint}
      </span>
    </span>
  );
}

/** Draws a stop's marker: a tick when done, an arrow when current, an open circle when ready, a padlock when locked. */
function StepMarker({ step, state }: { step: RailStepKey; state: StepState }) {
  return (
    <span aria-hidden="true" className="absolute top-1.5 left-0 size-6">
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

/** What unlocks a locked step, as in "Locked. Run a test to unlock"; nothing for any other step. */
function lockHint(step: RailStepKey, state: StepState): string | undefined {
  if (state !== 'locked' || step === 'prepare') return undefined;
  return stepLockedHint(stepUnlockLines[step]);
}
