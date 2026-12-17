import { useEffect, useRef } from 'react';
import { useCardMotion } from './useCardMotion';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import type { PolicyVersion, WorldCitizen } from '../types';
import { endsJourney, journeyOf, otherVersionStep, placeOf } from './journey';
import { worldPalette } from './palette';
import { localStep } from './stepText';
import type { HudController } from './useHudController';
import { CitizenAvatar, ClauseTab, ResultBadge } from './WorldTags';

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
  const raw = journey.steps[index];
  const step = raw && localStep(raw, state.lang);
  const action = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  useCardMotion(card);
  useEffect(() => { action.current?.focus(); }, [index, state.version]);
  if (!step) return null;

  const isLast = index >= journey.steps.length - 1;
  const ends = endsJourney(step) || isLast;
  const place = placeOf(world, player, state.version, index);
  const placeName = t(place.key, { n: place.n });
  const nextPlace = placeOf(world, player, state.version, index + 1);
  const titleId = 'policy-world-stop-title';
  const other: PolicyVersion = state.version === 'original' ? 'amended' : 'original';

  const goesOn = isLast ? t('stop.last') : t('stop.next', { place: t(nextPlace.key, { n: nextPlace.n }) });
  const outcomeLine = step.result === 'blocked'
    ? t('stop.endsBlocked', { name: player.displayName })
    : step.result === 'unclear'
      ? `${t('stop.unclear', { name: player.displayName })} ${goesOn}`
      : goesOn;

  const placeAccent: Record<string, string> = {
    'place.aidOffice': worldPalette.civicRoof.css,
    'place.payment': worldPalette.waterDeep.css,
    'place.registry': worldPalette.shutter.css,
    'place.documents': worldPalette.roofClay.css,
    'place.assessment': worldPalette.civicRoof.css,
    'place.service': worldPalette.shutter.css,
  };
  const topAccent = placeAccent[place.key] ?? worldPalette.civicRoof.css;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      ref={card}
      data-testid="stop-card"
      style={{ borderTopColor: topAccent }}
      className={cn('pointer-events-auto flex max-h-full w-[22.5rem] xl:w-[23.75rem] flex-col overflow-hidden rounded-panel border border-hairline border-t-[3px] bg-panel text-ink shadow-overlay', className)}
    >
      <header className="flex shrink-0 items-start gap-2.5 border-b border-hairline px-5 pt-4 pb-3.5">
        <CitizenAvatar id={player.id} name={player.displayName} size="sm" className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-meta text-ink-muted">
            {player.displayName} · {t('stop.counter', { n: index + 1, total: journey.steps.length })} · {placeName}
          </p>
          <h2 id={titleId} className="mt-0.5 text-title font-semibold">{step.label || placeName}</h2>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <p className="text-meta font-semibold text-ink-muted">{t(state.version === 'original' ? 'dialogue.underOriginal' : 'dialogue.underAmended')}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <ResultBadge result={step.result} t={t} />
          {step.clauseRef && <ClauseTab clauseRef={step.clauseRef} t={t} />}
        </div>
        {step.text && <p className="mt-2.5 max-w-[68ch] text-body [overflow-wrap:anywhere]">{step.text}</p>}
        {step.check && <p className="mt-2 rounded-control bg-unknown-tint p-2 text-meta text-unknown">{t(`stop.${step.check}`)}</p>}

        {world.hasAmendment && <OtherVersionStop hud={hud} player={player} index={index} currentStep={step} version={other} />}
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
  index: number;
  currentStep: ReturnType<typeof localStep>;
  version: PolicyVersion;
}

/** How the same check goes under the other version: collapsed to one line when identical, otherwise its result and reason. */
function OtherVersionStop({ hud, player, index, currentStep, version }: OtherVersionStopProps) {
  const { t, state } = hud;
  const paired = otherVersionStep(player, state.version, index);
  const match = paired && localStep(paired, state.lang);

  const isIdentical = Boolean(
    match &&
    match.result === currentStep.result &&
    match.text === currentStep.text &&
    (match.clauseRef ?? null) === (currentStep.clauseRef ?? null) &&
    (match.check ?? null) === (currentStep.check ?? null),
  );

  if (isIdentical) {
    const sameText = version === 'amended'
      ? (state.lang === 'ms' ? 'Sama di bawah polisi dipinda.' : 'Same under the amended policy.')
      : (state.lang === 'ms' ? 'Sama di bawah polisi asal.' : 'Same under the original policy.');
    return (
      <div className="mt-4 border-t border-hairline pt-3" data-testid="stop-other-version">
        <p className="text-meta text-ink-muted">{sameText}</p>
      </div>
    );
  }

  return (
    <div className="mt-4 border-t border-hairline pt-3.5" data-testid="stop-other-version">
      <p className="text-meta font-semibold text-ink-muted">{t(version === 'original' ? 'dialogue.underOriginal' : 'dialogue.underAmended')}</p>
      {match ? (
        <>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <ResultBadge result={match.result} t={t} />
            {match.clauseRef && <ClauseTab clauseRef={match.clauseRef} t={t} />}
          </div>
          {match.text && <p className="mt-2 text-meta text-ink-muted [overflow-wrap:anywhere]">{match.text}</p>}
          {match.check && <p className="mt-2 text-meta text-unknown">{t(`stop.${match.check}`)}</p>}
        </>
      ) : (
        <p className="mt-1.5 text-meta text-ink-muted">{t('journey.notReached')}</p>
      )}
    </div>
  );
}
