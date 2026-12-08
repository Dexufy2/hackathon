import { useId, useRef, type ReactNode } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { Check, Circle } from 'lucide-react';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';

/** Clears inline transform and opacity properties without triggering GSAP CSSPlugin reparenting. */
function clearInlineMotion(element: HTMLElement | null): void {
  if (!element) return;
  element.style.removeProperty('transform');
  element.style.removeProperty('translate');
  element.style.removeProperty('rotate');
  element.style.removeProperty('scale');
  element.style.removeProperty('opacity');
}

// Focused GSAP-animated loading stage shared across every async phase of Civic Zero (policy reading, live simulation,
// revision reading/retest, and report summary writing). Keeps full motion active, crossfades live status updates,
// animates determinate or indeterminate progress bars, and highlights each real backend stage as it progresses.

gsap.registerPlugin(useGSAP);

export type StageStepState = 'done' | 'active' | 'pending';

export interface StageStep {
  id: string;
  label: string;
  detail?: string;
  state: StageStepState;
}

export interface StageLoaderProps {
  /** Primary heading naming the active phase, such as "Testing policy version 1". */
  title: string;
  /** Live changing sentence naming what is loading right now; crossfades smoothly on change. */
  statusText: string;
  /** Optional small context badge beside the title, such as "Round 2 of 3" or "OpenDOSM + Nova 2 Lite". */
  badge?: string;
  /** Determinate progress from 0 to 100; omit for a smooth indeterminate bar. */
  progressPct?: number;
  /** Optional real-time breakdown steps showing completed, active, and upcoming backend stages. */
  steps?: readonly StageStep[];
  /** Optional compact live metric strip (e.g., citizens tested, issues found, coverage). */
  metrics?: ReactNode;
  /** Optional single-line live activity ticker that smoothly fades when a new event arrives. */
  ticker?: string;
  /** Optional bottom action bar (such as Stop with inline confirmation). */
  actions?: ReactNode;
  /** "stage" fills the height left in its column (the shell's content area is a full-height column) and centres the
   * card there, between whatever sits above and below it; "inline" fits cleanly inside a panel. */
  variant?: 'stage' | 'inline';
  className?: string;
}

/** Renders a focused, GSAP-animated phase loading stage driven by real backend progress state. */
export function StageLoader(props: StageLoaderProps) {
  const { title, statusText, badge, progressPct, steps, metrics, ticker, actions, variant = 'stage', className } = props;
  const headingId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const tickerRef = useRef<HTMLParagraphElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const activeStepId = steps?.find((step) => step.state === 'active')?.id ?? '';
  const clampedPct = progressPct === undefined ? undefined : Math.max(0, Math.min(100, Math.round(progressPct)));

  // Entrance and continuous orbital emblem motion.
  useGSAP(
    () => {
      const card = rootRef.current?.querySelector<HTMLElement>('[data-stage-card]');
      if (card) {
        gsap.fromTo(
          card,
          { opacity: 0, y: 12, scale: 0.99 },
          { opacity: 1, y: 0, scale: 1, duration: 0.34, ease: 'power3.out', onComplete: () => clearInlineMotion(card) },
        );
      }
      const ring = rootRef.current?.querySelector<SVGElement>('[data-stage-orbit]');
      if (ring) {
        gsap.to(ring, { rotation: 360, duration: 1.5, repeat: -1, ease: 'none', svgOrigin: '22 22' });
      }
      const pulse = rootRef.current?.querySelector<HTMLElement>('[data-stage-pulse]');
      if (pulse) {
        gsap.to(pulse, { scale: 1.45, opacity: 0, duration: 1.5, repeat: -1, ease: 'power2.out' });
      }
    },
    { scope: rootRef },
  );

  // Smoothly crossfade the status line whenever the current backend state text changes.
  useGSAP(
    () => {
      const node = statusRef.current;
      if (!node) return;
      gsap.fromTo(
        node,
        { opacity: 0, y: 6 },
        { opacity: 1, y: 0, duration: 0.24, ease: 'power2.out', onComplete: () => clearInlineMotion(node) },
      );
    },
    { scope: rootRef, dependencies: [statusText] },
  );

  // Smoothly animate the determinate progress bar when progressPct updates.
  useGSAP(
    () => {
      if (!barRef.current || clampedPct === undefined) return;
      gsap.to(barRef.current, { width: `${clampedPct}%`, duration: 0.42, ease: 'power2.out' });
    },
    { scope: rootRef, dependencies: [clampedPct] },
  );

  // Gently settle the newly active stage step row.
  useGSAP(
    () => {
      if (!activeStepId || !rootRef.current) return;
      const activeRow = rootRef.current.querySelector<HTMLElement>(`[data-stage-step="${activeStepId}"]`);
      if (!activeRow) return;
      gsap.fromTo(
        activeRow,
        { opacity: 0.65, x: -6 },
        { opacity: 1, x: 0, duration: 0.28, ease: 'power2.out', onComplete: () => clearInlineMotion(activeRow) },
      );
    },
    { scope: rootRef, dependencies: [activeStepId] },
  );

  // Gently glide in the live ticker whenever a new activity line arrives.
  useGSAP(
    () => {
      const node = tickerRef.current;
      if (!ticker || !node) return;
      gsap.fromTo(
        node,
        { opacity: 0, y: 4 },
        { opacity: 1, y: 0, duration: 0.22, ease: 'power2.out', onComplete: () => clearInlineMotion(node) },
      );
    },
    { scope: rootRef, dependencies: [ticker] },
  );

  const card = (
    <section
      data-stage-card=""
      aria-labelledby={headingId}
      className={cn(
        'w-full rounded-panel border bg-panel',
        variant === 'stage'
          ? 'max-w-[680px] border-hairline p-6 shadow-[var(--shadow-overlay)] sm:p-8'
          : 'border-signboard/25 p-5',
        className,
      )}
    >
      <div className="flex items-start gap-4">
        <StageEmblem />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className={variant === 'stage' ? 'text-section text-ink' : 'text-title text-ink'}>
              {title}
            </h2>
            {badge && (
              <span className="inline-flex items-center rounded-tag bg-selected px-2 py-0.5 text-caption font-semibold text-signboard">
                {badge}
              </span>
            )}
          </div>
          <p ref={statusRef} role="status" aria-live="polite" className="mt-1.5 text-body text-ink-muted">
            {statusText}
          </p>
        </div>
        {clampedPct !== undefined && (
          <span className={[figureClass, 'flex-none text-title text-signboard'].join(' ')}>
            {clampedPct}%
          </span>
        )}
      </div>

      <div aria-hidden="true" className="mt-5">
        {clampedPct !== undefined ? (
          <div className="h-2 w-full overflow-hidden rounded-full bg-selected">
            <div ref={barRef} style={{ width: `${clampedPct}%` }} className="h-full rounded-full bg-signboard" />
          </div>
        ) : (
          <div className="civic-progress-track h-2">
            <div className="civic-progress-bar" />
          </div>
        )}
      </div>

      {steps && steps.length > 0 && <StageStepList steps={steps} />}

      {metrics && <div className="mt-5">{metrics}</div>}

      {ticker && (
        <div className="mt-4 rounded-control border border-hairline bg-subtle px-3.5 py-2">
          <p ref={tickerRef} className="truncate text-meta text-ink-muted">
            {ticker}
          </p>
        </div>
      )}

      {actions && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
          {actions}
        </div>
      )}
    </section>
  );

  if (variant === 'inline') {
    return <div ref={rootRef}>{card}</div>;
  }

  return (
    <div
      ref={rootRef}
      className="flex w-full flex-1 items-center justify-center py-4"
    >
      {card}
    </div>
  );
}

/** Draws a calm civic orbital signal icon driven by GSAP. */
function StageEmblem() {
  return (
    <div aria-hidden="true" className="relative mt-0.5 grid size-11 shrink-0 place-items-center">
      <span data-stage-pulse="" className="absolute inset-1 rounded-full bg-signboard/20" />
      <svg viewBox="0 0 44 44" className="size-11 text-signboard">
        <circle cx="22" cy="22" r="18" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="2.5" />
        <circle
          data-stage-orbit=""
          cx="22"
          cy="22"
          r="18"
          fill="none"
          stroke="currentColor"
          strokeDasharray="34 80"
          strokeLinecap="round"
          strokeWidth="3"
        />
        <circle cx="22" cy="22" r="5" fill="currentColor" />
      </svg>
    </div>
  );
}

/** Displays the ordered backend steps with done, active, and pending states. */
function StageStepList({ steps }: { steps: readonly StageStep[] }) {
  return (
    <ol className="mt-5 grid gap-2">
      {steps.map((step) => (
        <li
          key={step.id}
          data-stage-step={step.id}
          className={cn(
            'flex items-start gap-3 rounded-control border px-3.5 py-2.5 transition-colors',
            step.state === 'active' && 'border-signboard/35 bg-selected-soft',
            step.state === 'done' && 'border-hairline bg-subtle/50',
            step.state === 'pending' && 'border-transparent bg-transparent',
          )}
        >
          <StageStepIcon state={step.state} />
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                'text-table leading-snug',
                step.state === 'active' && 'font-semibold text-ink',
                step.state === 'done' && 'font-medium text-ink',
                step.state === 'pending' && 'text-ink-muted',
              )}
            >
              {step.label}
            </p>
            {step.detail && <p className="mt-0.5 text-meta text-ink-muted">{step.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Draws the icon for one stage step: green tick when done, pulsing blue dot when active, quiet ring when pending. */
function StageStepIcon({ state }: { state: StageStepState }) {
  if (state === 'done') {
    return (
      <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-can-tint text-can">
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (state === 'active') {
    return (
      <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-selected text-signboard">
        <span className="size-2 rounded-full bg-signboard animate-pulse" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center text-control">
      <Circle className="size-3.5" strokeWidth={2} />
    </span>
  );
}
