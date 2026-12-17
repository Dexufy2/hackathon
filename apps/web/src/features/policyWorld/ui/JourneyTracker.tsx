import { PlainStopSign } from '@components/OutcomeTag/OutcomeSigns';
import { cn } from '@utils/cn';
import type { WorldCitizen } from '../types';
import { journeyOf, placeOf } from './journey';
import type { HudController } from './useHudController';
import { ResultSign } from './WorldTags';

// The player's journey as a line of stops, drawn like Civic Zero's step rail: each stop shows its state twice, as a
// sign and as a word. Results appear only once a stop is reached, so the walk is never spoiled; the next stop is
// marked "Next" and the rest "Not reached yet".

interface JourneyTrackerProps {
  hud: HudController;
  player: WorldCitizen;
  className?: string;
}

/** The journey line for the citizen being played, under the current version. */
export function JourneyTracker({ hud, player, className }: JourneyTrackerProps) {
  const { t, state } = hud;
  const journey = journeyOf(player, state.version);
  const titleId = 'policy-world-journey-title';

  return (
    <section aria-labelledby={titleId} className={cn('pointer-events-auto rounded-panel border border-hairline bg-panel px-4 py-3.5 text-ink shadow-overlay', className)}>
      <h2 id={titleId} className="text-meta font-semibold text-ink-muted">{t('journey.title', { name: player.displayName })}</h2>
      <ol className="mt-2 flex flex-col">
        {journey.steps.map((step, index) => {
          const reached = index < state.reached;
          const next = index === state.reached;
          const place = placeOf(index);
          return (
            <li key={`${index}-${step.label}`} className="relative flex items-start gap-2.5 pb-2.5 last:pb-0" aria-current={next ? 'step' : undefined}>
              {index < journey.steps.length - 1 && (
                <span aria-hidden="true" className="absolute top-6 bottom-0 left-[9.5px] w-px bg-hairline" />
              )}
              {reached ? (
                <ResultSign result={step.result} className="relative bg-panel" />
              ) : (
                <PlainStopSign className={cn('relative size-5 shrink-0', next ? 'text-signboard' : 'text-control')} />
              )}
              <span className="min-w-0 flex-1">
                <span className={cn('block text-table font-semibold', !reached && !next && 'text-ink-muted')}>
                  {t(place.key, { n: place.n })}
                </span>
                <span className="block text-caption text-ink-muted">
                  {reached ? t(`result.${step.result}`) : next ? t('journey.next') : t('journey.notReached')}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
