import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import type { Lang, PolicyVersion, WorldCitizen } from '../types';
import { citizenFacts, formatRinggit } from './citizenFacts';
import { GameCard } from './GameCard';
import { journeyDifferences, journeyOf, lastReachedIndex, placeOf } from './journey';
import type { HudTranslate } from './storyAdapter';
import type { HudController } from './useHudController';
import { ClauseTab, OutcomeBadge, ResultBadge } from './WorldTags';

// How the citizen's month ends, under both versions side by side: what they received, how far they got, and what
// that let them do. Below, only the stops where the two versions part ways, each with the clause and reason. The
// version just played is marked. From here the officer replays under the other version, picks someone else, or goes
// back to the report.

interface EndingCardProps {
  hud: HudController;
  player: WorldCitizen;
  onBackToReport(): void;
}

/** The ending card comparing the original and amended policy for the citizen just played. */
export function EndingCard({ hud, player, onBackToReport }: EndingCardProps) {
  const { world, t, state, setVersion, chooseAnother } = hud;
  const titleId = 'policy-world-ending-title';
  const versions: PolicyVersion[] = world.hasAmendment ? ['original', 'amended'] : ['original'];
  const other: PolicyVersion = state.version === 'original' ? 'amended' : 'original';
  const differences = world.hasAmendment ? journeyDifferences(player) : [];

  return (
    <GameCard
      labelledBy={titleId}
      header={(
        <>
          <h2 id={titleId} className="text-section font-semibold">{t('ending.title', { name: player.displayName })}</h2>
          <p className="mt-1 text-meta text-ink-muted">{citizenFacts(player, t, state.lang).join(' · ')}</p>
        </>
      )}
      actions={(
        <>
          <Button variant="outline" onClick={onBackToReport}>{t('pause.back')}</Button>
          <Button variant="outline" onClick={chooseAnother}>{t('ending.chooseAnother')}</Button>
          {world.hasAmendment && (
            <Button data-autofocus onClick={() => setVersion(other)}>
              {t(other === 'original' ? 'ending.replayOriginal' : 'ending.replayAmended')}
            </Button>
          )}
        </>
      )}
    >
      <div className={cn('grid gap-3', versions.length === 2 && 'grid-cols-2')}>
        {versions.map((version) => (
          <VersionResult key={version} player={player} version={version} played={version === state.version} t={t} lang={state.lang} />
        ))}
      </div>

      {world.hasAmendment && (
        <section className="mt-6" aria-labelledby="policy-world-differences">
          <h3 id="policy-world-differences" className="text-title font-semibold">{t('ending.differences')}</h3>
          {differences.length === 0 ? (
            <p className="mt-1.5 text-body text-ink-muted">{t('ending.same', { name: player.displayName })}</p>
          ) : (
            <ul className="mt-2.5 flex flex-col divide-y divide-hairline rounded-panel border border-hairline">
              {differences.map((row) => (
                <li key={row.index} className="grid grid-cols-2 gap-4 px-4 py-3" data-testid="ending-difference">
                  {(['original', 'amended'] as const).map((version) => {
                    const step = row[version];
                    return (
                      <div key={version} className="min-w-0">
                        <p className="text-caption text-ink-muted">{`${stopName(row.index, t)} · ${t(version === 'original' ? 'toggle.original' : 'toggle.amended')}`}</p>
                        {step ? (
                          <>
                            <p className="mt-0.5 text-table font-semibold [overflow-wrap:anywhere]">{step.label || stopName(row.index, t)}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              <ResultBadge result={step.result} t={t} />
                              {step.clauseRef && <ClauseTab clauseRef={step.clauseRef} t={t} />}
                            </div>
                            {step.text && <p className="mt-1.5 text-meta text-ink-muted [overflow-wrap:anywhere]">{step.text}</p>}
                          </>
                        ) : (
                          <p className="mt-0.5 text-meta text-ink-muted">{t('journey.notReached')}</p>
                        )}
                      </div>
                    );
                  })}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </GameCard>
  );
}

/** The town stop of a step, such as "Aid office" or "Stop 5". */
function stopName(index: number, t: HudTranslate): string {
  const place = placeOf(index);
  return t(place.key, { n: place.n });
}

interface VersionResultProps {
  player: WorldCitizen;
  version: PolicyVersion;
  played: boolean;
  t: HudTranslate;
  lang: Lang;
}

/** One side of the comparison: outcome, amount received, how far they got and what it let them do. */
function VersionResult({ player, version, played, t, lang }: VersionResultProps) {
  const journey = journeyOf(player, version);
  const last = lastReachedIndex(journey);
  const lastStep = journey.steps[last];
  const gotThrough = last === journey.steps.length - 1 && lastStep?.result !== 'blocked';
  const place = placeOf(last);
  const life = journey.outcome === 'eligible' && (journey.benefitRm ?? 1) > 0
    ? t('ending.couldDo')
    : journey.outcome === 'unclear' ? t('ending.waiting') : t('ending.couldNot');

  return (
    <section
      data-version={version}
      data-played={played || undefined}
      aria-label={t(version === 'original' ? 'toggle.original' : 'toggle.amended')}
      className={cn('flex flex-col rounded-panel border p-4', played ? 'border-signboard bg-selected-soft' : 'border-hairline bg-panel')}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-title font-semibold">{t(version === 'original' ? 'toggle.original' : 'toggle.amended')}</h3>
        {played && <p className="text-caption font-semibold text-signboard">{t('ending.played')}</p>}
      </div>
      <OutcomeBadge outcome={journey.outcome} t={t} className="mt-2 self-start" />
      <p className="mt-4 text-caption text-ink-muted">{t('ending.received')}</p>
      <p className="font-num text-count font-semibold tabular-nums" data-testid={`received-${version}`}>
        {journey.benefitRm === null ? <span className="font-ui text-title">{t('ending.noAmount')}</span> : formatRinggit(journey.benefitRm, lang)}
      </p>
      <p className="mt-3 text-meta text-ink">
        {gotThrough
          ? t('ending.reachedAll', { total: journey.steps.length })
          : t('ending.stoppedAt', { n: last + 1, label: lastStep?.label || t(place.key, { n: place.n }) })}
      </p>
      <p className="mt-1 text-body">{life}</p>
    </section>
  );
}
