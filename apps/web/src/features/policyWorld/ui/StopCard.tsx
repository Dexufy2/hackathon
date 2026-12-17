import { useEffect, useRef } from 'react';
import { useCardMotion } from './useCardMotion';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import type { PolicyVersion, WorldCitizen } from '../types';
import { endsJourney, journeyOf, pairedSteps, placeOf } from './journey';
import type { HudController } from './useHudController';
import { ClauseTab, ResultBadge } from './WorldTags';

// What happens at one stop of the citizen's journey, under the version the town is living: the result (passed,
// blocked or unclear), the rules engine's reason in plain words with the clause it rests on, and how the same stop
// goes under the other version. Its one action moves on to the next stop, or to the ending when this stop ends the
// walk: a blocked stop, or the last one. An unclear stop says so and the walk goes on, as it does in the engine. It floats beside the player, so the town stays in view; Esc or the button closes it.

interface StopCardProps {
  hud: HudController;
  player: WorldCitizen;
  index: number;
  className?: string;
}

/** The card for stop `index` of the player's journey under the current version. */
export function StopCard({ hud, player, index, className }: StopCardProps) {
  const { world, t, state, closeStop } = hud;
  const journey = journeyOf(player, state.version);
  const step = journey.steps[index];
  const action = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  useCardMotion(card);
  useEffect(() => { action.current?.focus(); }, [index, state.version]);
  if (!step) return null;

  const isLast = index >= journey.steps.length - 1;
  const ends = endsJourney(step) || isLast;
  const place = placeOf(index);
  const placeName = t(place.key, { n: place.n });
  const nextPlace = placeOf(index + 1);
  const titleId = 'policy-world-stop-title';
  const other: PolicyVersion = state.version === 'original' ? 'amended' : 'original';

  const goesOn = isLast ? t('stop.last') : t('stop.next', { place: t(nextPlace.key, { n: nextPlace.n }) });
  const outcomeLine = step.result === 'blocked'
    ? t('stop.endsBlocked', { name: player.displayName })
    : step.result === 'unclear'
      ? `${t('stop.unclear', { name: player.displayName })} ${goesOn}`
      : goesOn;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      ref={card}
      data-testid="stop-card"
      className={cn('pointer-events-auto flex max-h-full w-[25rem] flex-col overflow-hidden rounded-panel border border-hairline bg-panel text-ink shadow-overlay', className)}
    >
      <header className="shrink-0 border-b border-hairline px-5 pt-4 pb-3.5">
        <p className="text-meta text-ink-muted">
          {player.displayName} · {t('stop.counter', { n: index + 1, total: journey.steps.length })} · {placeName}
        </p>
        <h2 id={titleId} className="mt-0.5 text-title font-semibold">{step.label || placeName}</h2>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <p className="text-meta font-semibold text-ink-muted">{t(state.version === 'original' ? 'dialogue.underOriginal' : 'dialogue.underAmended')}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <ResultBadge result={step.result} t={t} />
          {step.clauseRef && <ClauseTab clauseRef={step.clauseRef} t={t} />}
        </div>
        {step.text && <p className="mt-2.5 max-w-[68ch] text-body [overflow-wrap:anywhere]">{step.text}</p>}
        {step.check && <p className="mt-2 rounded-control bg-unknown-tint p-2 text-meta text-unknown">{t(`stop.${step.check}`)}</p>}

        {world.hasAmendment && <OtherVersionStop hud={hud} player={player} label={step.label} index={index} version={other} />}
      </div>

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-hairline bg-subtle px-5 py-3">
        <p className="min-w-0 flex-[1_1_10rem] text-meta text-ink">{outcomeLine}</p>
        <Button ref={action} onClick={closeStop}>{ends ? t('stop.seeEnding') : t('stop.continue')}</Button>
      </footer>
    </section>
  );
}

interface OtherVersionStopProps {
  hud: HudController;
  player: WorldCitizen;
  label: string;
  index: number;
  version: PolicyVersion;
}

/** How the same stop goes under the other version: its result, and its reason when that differs. */
function OtherVersionStop({ hud, player, label, index, version }: OtherVersionStopProps) {
  const { t, state } = hud;
  const here = journeyOf(player, state.version).steps[index];
  const row = pairedSteps(player).find((pair) => pair[state.version] === here);
  const match = label ? row?.[version] : journeyOf(player, version).steps[index];
  const sameText = match && here && match.text === here.text && match.result === here.result && match.clauseRef === here.clauseRef;

  return (
    <div className="mt-4 border-t border-hairline pt-3.5" data-testid="stop-other-version">
      <p className="text-meta font-semibold text-ink-muted">{t(version === 'original' ? 'dialogue.underOriginal' : 'dialogue.underAmended')}</p>
      {match ? (
        <>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <ResultBadge result={match.result} t={t} />
            {match.clauseRef && !sameText && <ClauseTab clauseRef={match.clauseRef} t={t} />}
          </div>
          {!sameText && match.text && <p className="mt-2 text-meta text-ink-muted [overflow-wrap:anywhere]">{match.text}</p>}
          {match.check && <p className="mt-2 text-meta text-unknown">{t(`stop.${match.check}`)}</p>}
        </>
      ) : (
        <p className="mt-1.5 text-meta text-ink-muted">{t('journey.notReached')}</p>
      )}
    </div>
  );
}
