import { useRef } from 'react';
import { cn } from '@utils/cn';
import type { WorldCitizen } from '../types';
import { journeyDifferences, journeyOf, placeOf } from './journey';
import { isAppealStep, stepLabel } from './stepText';
import type { HudController } from './useHudController';
import { ResultSign } from './WorldTags';

// The player's journey as a compact row of numbered stops, drawn like Civic Zero's step rail: each stop shows its
// state as a sign once reached, and highlights the current stop plus any stop where Original vs Amended differ.
// When a "Play as" link opened the town as this citizen, one line under the title names their test citizen id.

interface JourneyTrackerProps {
  hud: HudController;
  player: WorldCitizen;
  /** The citizen a "Play as" link opened the town with, if any. */
  linkedCitizenId?: string;
  className?: string;
}

/** The compact journey line for the citizen being played, under the current version. */
export function JourneyTracker({ hud, player, linkedCitizenId, className }: JourneyTrackerProps) {
  const { world, t, state } = hud;
  const journey = journeyOf(player, state.version);
  const titleId = 'policy-world-journey-title';
  const list = useRef<HTMLOListElement>(null);

  const differences = world.hasAmendment ? journeyDifferences(player) : [];
  const diffSteps = new Set(
    differences
      .map((row) => row[state.version])
      .filter((step): step is NonNullable<typeof step> => Boolean(step)),
  );
  const diffIndex = journey.steps.findIndex((step) => diffSteps.has(step));

  const currentIndex = Math.min(state.reached, Math.max(0, journey.steps.length - 1));
  const currentStep = journey.steps[state.reached];
  const currentPlace = currentStep ? placeOf(world, player, state.version, currentIndex) : null;

  return (
    <section
      aria-labelledby={titleId}
      className={cn('pointer-events-auto rounded-panel border border-hairline bg-panel px-3.5 py-2.5 text-ink shadow-overlay', className)}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={titleId} className="truncate text-table font-semibold">{t('journey.title', { name: player.displayName })}</h2>
        {/* "Stop 1 of 6", as on the stop card: a bare "0/6" in the slashed-zero face was misread as "6/6". */}
        <span className="shrink-0 text-caption text-ink-muted tabular-nums" data-testid="journey-count">
          {t('stop.counter', { n: Math.min(state.reached + 1, journey.steps.length), total: journey.steps.length })}
        </span>
      </div>
      {player.id === linkedCitizenId && (
        <p data-testid="play-as-note" className="mt-0.5 text-meta text-ink-muted [overflow-wrap:anywhere]">
          {t('journey.linked', { id: player.id, name: player.displayName })}
        </p>
      )}

      <ol ref={list} className="mt-2 flex flex-wrap items-center gap-1.5">
        {journey.steps.map((step, index) => {
          const reached = index < state.reached;
          const next = index === state.reached;
          const differs = diffSteps.has(step);
          const place = placeOf(world, player, state.version, index);
          const label = stepLabel(step.label, state.lang) || t(place.key, { n: place.n });
          return (
            <li
              key={`${index}-${step.label}`}
              aria-current={next ? 'step' : undefined}
              title={`${index + 1}. ${t(place.key, { n: place.n })} — ${label}`}
              className="relative flex items-center"
            >
              {reached ? (
                <span
                  className={cn(
                    'grid size-6 place-items-center rounded-full bg-panel',
                    differs && 'ring-2 ring-signboard/50',
                  )}
                >
                  <ResultSign result={step.result} appeal={isAppealStep(step)} className="size-5" />
                </span>
              ) : (
                <span
                  className={cn(
                    'grid size-6 place-items-center rounded-full text-caption font-semibold tabular-nums transition-colors',
                    next
                      ? 'bg-signboard text-white ring-2 ring-signboard/25'
                      : differs
                        ? 'border border-signboard bg-selected-soft text-signboard'
                        : 'border border-control bg-panel text-ink-muted',
                  )}
                >
                  {index + 1}
                </span>
              )}
              <span className="sr-only">
                {`${t(place.key, { n: place.n })}: ${reached ? t(`result.${step.result}`) : next ? t('journey.next') : t('journey.notReached')}`}
              </span>
            </li>
          );
        })}
      </ol>

      {currentStep && currentPlace ? (
        <p className="mt-2 truncate text-meta text-ink">
          <span className="font-semibold text-signboard">{t('journey.next')}:</span>{' '}
          <span>{t(currentPlace.key, { n: currentPlace.n })}</span>
          {currentStep.label ? <span className="text-ink-muted"> · {stepLabel(currentStep.label, state.lang)}</span> : null}
        </p>
      ) : (
        <p className="mt-2 text-meta text-ink-muted">{t('stop.last')}</p>
      )}

      {diffIndex >= 0 && (
        <p className="mt-1 text-caption font-semibold text-signboard">
          {state.lang === 'ms'
            ? `Berbeza di Hentian ${diffIndex + 1}`
            : `Differs at Stop ${diffIndex + 1}`}
        </p>
      )}
    </section>
  );
}
