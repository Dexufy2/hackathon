import { useEffect, useRef } from 'react';
import { cn } from '@utils/cn';
import type { WorldCitizen } from '../types';
import { journeyOf, placeOf } from './journey';
import { stepLabel } from './stepText';
import type { HudController } from './useHudController';
import { ResultSign } from './WorldTags';

// The player's journey as a line of stops, drawn like Civic Zero's step rail: each stop shows its state twice, as a
// sign and as a word. Results appear only once a stop is reached, so the walk is never spoiled; the next stop is
// marked "Next" and the rest "Not reached yet". When a "Play as" link opened the town as this citizen, one line under
// the title names their test citizen id, since the town gives everyone a made-up name.

interface JourneyTrackerProps {
  hud: HudController;
  player: WorldCitizen;
  /** The citizen a "Play as" link opened the town with, if any. */
  linkedCitizenId?: string;
  className?: string;
}

/** The journey line for the citizen being played, under the current version. */
export function JourneyTracker({ hud, player, linkedCitizenId, className }: JourneyTrackerProps) {
  const { world, t, state } = hud;
  const journey = journeyOf(player, state.version);
  const titleId = 'policy-world-journey-title';
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>('[aria-current="step"]');
    const panel = list.current?.parentElement;
    if (panel && row) {
      const distance = row.getBoundingClientRect().bottom - panel.getBoundingClientRect().bottom;
      if (state.reached === 0) panel.scrollTop = 0;
      else if (distance > 0) panel.scrollTop += distance + 12;
    }
  }, [state.reached]);

  return (
    <section aria-labelledby={titleId} className={cn('pointer-events-auto rounded-panel border border-hairline bg-panel px-4 py-3.5 text-ink shadow-overlay', className)}>
      <h2 id={titleId} className="text-title font-semibold">{t('journey.title', { name: player.displayName })}</h2>
      {player.id === linkedCitizenId && (
        <p data-testid="play-as-note" className="mt-0.5 text-meta text-ink-muted [overflow-wrap:anywhere]">
          {t('journey.linked', { id: player.id, name: player.displayName })}
        </p>
      )}
      <ol ref={list} className="mt-2 flex flex-col">
        {journey.steps.map((step, index) => {
          const reached = index < state.reached;
          const next = index === state.reached;
          const place = placeOf(world, player, state.version, index);
          return (
            <li key={`${index}-${step.label}`} className={cn('relative flex items-start gap-2.5 rounded-control px-2 py-2', next && 'bg-selected text-signboard', !next && 'max-sm:hidden')} aria-current={next ? 'step' : undefined}>
              {index < journey.steps.length - 1 && (
                <span aria-hidden="true" className="absolute top-8 -bottom-2 left-[19.5px] w-px bg-hairline max-sm:hidden" />
              )}
              {reached ? (
                <ResultSign result={step.result} className="relative mt-0.5 bg-panel" />
              ) : (
                <span aria-hidden="true" className={cn('relative grid size-6 shrink-0 place-items-center rounded-full text-meta font-semibold', next ? 'bg-signboard text-white' : 'border border-control bg-panel text-ink-muted')}>{index + 1}</span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-1 text-table font-semibold">
                  {t(place.key, { n: place.n })}
                  <span className="text-caption">{reached ? t(`result.${step.result}`) : next ? t('journey.next') : ''}</span>
                </span>
                <span className="block text-meta text-ink-muted [overflow-wrap:anywhere]">
                  {reached || next ? stepLabel(step.label, state.lang) : t('journey.notReached')}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
