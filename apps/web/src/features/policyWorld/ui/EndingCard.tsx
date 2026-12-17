import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';
import type { CitizenJourney, Lang, PolicyVersion, WorldCitizen, WorldData } from '../types';
import { citizenFacts, firstName, formatRinggit } from './citizenFacts';
import { GameCard } from './GameCard';
import { journeyDifferences, journeyOf, lastReachedIndex, placeOf, stopPlaceName } from './journey';
import { isAppealStep, presentStep, stepLabel } from './stepText';
import type { HudTranslate } from './storyAdapter';
import type { HudController } from './useHudController';
import { CitizenAvatar, ClauseTab, OutcomeBadge, ResultBadge } from './WorldTags';

// How the citizen's month ends: a headline payoff sentence, a concise Original vs Amended strip with honest
// captions, and the full clause-by-clause diff folded behind a disclosure so the ending reads like a story payoff.

interface EndingCardProps {
  hud: HudController;
  player: WorldCitizen;
  onBackToReport(): void;
}

/** True when this version's claim rests on an appeal at some stop it reaches, so it is not a sure claim. */
function reachesClaimOnAppeal(journey: CitizenJourney): boolean {
  return journey.outcome === 'eligible' && journey.steps.slice(0, lastReachedIndex(journey) + 1).some(isAppealStep);
}

/** Builds the honest, plain-language headline payoff for the ending card. */
function endingHeadline(world: WorldData, player: WorldCitizen, t: HudTranslate, lang: Lang): string {
  const name = firstName(player.displayName);
  const amended = journeyOf(player, 'amended');
  const original = journeyOf(player, 'original');

  if (world.hasAmendment) {
    if (player.change === 'newly_helped') {
      if (amended.benefitRm !== null && amended.benefitRm > 0) {
        const amount = formatRinggit(amended.benefitRm, lang);
        if (reachesClaimOnAppeal(amended)) {
          return lang === 'ms'
            ? `Pindaan ini membuka laluan untuk ${name} menuntut ${amount}, jika rayuan berjaya.`
            : `The amendment opens a way for ${name} to claim ${amount}, if an appeal succeeds.`;
        }
        return t('ending.opensRoute', { name, amount });
      }
      return t('ending.opensRouteNoAmount', { name });
    }
    if (player.change === 'newly_blocked') {
      return lang === 'ms'
        ? `Pindaan ini menghalang ${name} daripada menuntut di bawah peraturan ini.`
        : `The amendment blocks ${name} from claiming under these rules.`;
    }
    if (amended.outcome === 'eligible' && amended.benefitRm !== null && amended.benefitRm > 0) {
      const amount = formatRinggit(amended.benefitRm, lang);
      return lang === 'ms'
        ? `${name} boleh menuntut ${amount} di bawah kedua-dua versi.`
        : `${name} can claim ${amount} under both versions.`;
    }
    return t('ending.same', { name });
  }

  if (original.outcome === 'eligible' && original.benefitRm !== null && original.benefitRm > 0) {
    const amount = formatRinggit(original.benefitRm, lang);
    return lang === 'ms'
      ? `${name} boleh menuntut ${amount} di bawah dasar ini.`
      : `${name} can claim ${amount} under this policy.`;
  }
  return lang === 'ms' ? `Laluan ${name} telah selesai.` : `${name}'s walk is complete.`;
}

/** The ending card comparing the original and amended policy for the citizen just played. */
export function EndingCard({ hud, player, onBackToReport }: EndingCardProps) {
  const { world, t, state, setVersion, chooseAnother } = hud;
  const titleId = 'policy-world-ending-title';
  const versions: PolicyVersion[] = world.hasAmendment ? ['original', 'amended'] : ['original'];
  const other: PolicyVersion = state.version === 'original' ? 'amended' : 'original';
  const differences = world.hasAmendment ? journeyDifferences(player) : [];
  const name = firstName(player.displayName);
  const newlyHelpedCount = world.citizens.filter((c) => c.change === 'newly_helped').length;
  const headline = endingHeadline(world, player, t, state.lang);

  return (
    <GameCard
      dock="right"
      labelledBy={titleId}
      header={(
        <div className="flex items-start gap-3">
          <CitizenAvatar id={player.id} name={player.displayName} />
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-title font-semibold text-ink-muted">{t('ending.title', { name: player.displayName })}</h2>
            <p className="mt-1 text-meta text-ink-muted">{citizenFacts(player, t, state.lang).join(' · ')}</p>
          </div>
        </div>
      )}
      actions={(
        // The replay is the one next move, so it takes the full first row; the two ways out share the row below.
        <div className="flex w-full flex-col gap-2">
          {world.hasAmendment && (
            <Button data-autofocus className="w-full" onClick={() => setVersion(other)}>
              {t(other === 'original' ? 'ending.replayOriginal' : 'ending.replayAmended')}
            </Button>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" onClick={onBackToReport}>{t('pause.back')}</Button>
            <Button variant="outline" data-autofocus={world.hasAmendment ? undefined : true} onClick={chooseAnother}>{t('ending.chooseAnother')}</Button>
          </div>
        </div>
      )}
    >
      <p className="text-section font-semibold text-ink">{headline}</p>
      {world.hasAmendment && player.change === 'newly_helped' && newlyHelpedCount > 0 && (
        <p className="mt-1 text-meta font-semibold text-signboard">
          {state.lang === 'ms'
            ? `${name} ialah 1 daripada ${newlyHelpedCount} orang yang baru dibantu oleh perubahan ini`
            : `${name} is 1 of ${newlyHelpedCount} people this change newly helps`}
        </p>
      )}

      <div className={cn('mt-4 grid gap-3', versions.length === 2 && 'sm:grid-cols-2')}>
        {versions.map((version) => (
          <VersionResult key={version} world={world} player={player} version={version} played={version === state.version} t={t} lang={state.lang} />
        ))}
      </div>

      {world.hasAmendment && (
        <details className="mt-5 rounded-panel border border-hairline bg-subtle/50 px-4 py-3">
          <summary className="cursor-pointer select-none text-table font-semibold text-signboard hover:underline">
            {t('ending.clauseDetails')}
            {differences.length > 0 ? ` (${differences.length})` : ''}
          </summary>
          {differences.length === 0 ? (
            <p className="mt-2 text-body text-ink-muted">{t('ending.same', { name: player.displayName })}</p>
          ) : (
            <ul className="mt-3 flex flex-col divide-y divide-hairline rounded-panel border border-hairline bg-panel">
              {differences.map((row, index) => (
                <li key={`${row.label}-${index}`} className="grid gap-4 px-4 py-3 sm:grid-cols-2" data-testid="ending-difference">
                  {(['original', 'amended'] as const).map((version) => {
                    const paired = row[version];
                    const step = paired && presentStep(paired, state.lang);
                    return (
                      <div key={version} className="min-w-0">
                        <p className="text-caption text-ink-muted">{t(version === 'original' ? 'toggle.original' : 'toggle.amended')}</p>
                        {paired && step ? (
                          <>
                            <p className="mt-0.5 text-table font-semibold [overflow-wrap:anywhere]">{step.label || t('place.aidOffice')}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              <ResultBadge result={step.result} t={t} appeal={isAppealStep(paired)} />
                              {step.clauseRef && <ClauseTab clauseRef={step.clauseRef} t={t} />}
                            </div>
                            {step.text && <p className="mt-1.5 text-meta text-ink-muted [overflow-wrap:anywhere]">{step.text}</p>}
                          </>
                        ) : (
                          <p className="mt-0.5 text-meta text-ink-muted">{t('ending.neverReached')}</p>
                        )}
                      </div>
                    );
                  })}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </GameCard>
  );
}

interface VersionResultProps {
  world: WorldData;
  player: WorldCitizen;
  version: PolicyVersion;
  played: boolean;
  t: HudTranslate;
  lang: Lang;
}

/** One side of the comparison: outcome, amount received, how far they got and what it let them do. */
function VersionResult({ world, player, version, played, t, lang }: VersionResultProps) {
  const journey = journeyOf(player, version);
  const last = lastReachedIndex(journey);
  const lastStep = journey.steps[last];
  const gotThrough = last === journey.steps.length - 1 && lastStep?.result !== 'blocked';
  const place = placeOf(world, player, version, last);
  const check = journey.steps.find((step) => step.check)?.check;
  const uncertain = journey.outcome === 'unclear' || Boolean(check);
  // When this version does not end in a claim, the check that decided it, in plain words with its clause.
  const decidingRaw = journey.outcome === 'eligible'
    ? null
    : journey.steps.slice(0, last + 1).find((step) => step.result === 'blocked' || step.result === 'unclear') ?? null;
  const deciding = decidingRaw && presentStep(decidingRaw, lang);
  const onAppeal = reachesClaimOnAppeal(journey);

  return (
    <section
      data-version={version}
      data-played={played || undefined}
      aria-label={t(version === 'original' ? 'toggle.original' : 'toggle.amended')}
      className={cn('flex flex-col rounded-panel border p-3.5', played ? 'border-signboard bg-selected-soft' : 'border-hairline bg-panel')}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-table font-semibold">{t(version === 'original' ? 'toggle.original' : 'toggle.amended')}</h3>
        {played && <p className="text-caption font-semibold text-signboard">{t('ending.played')}</p>}
      </div>
      <OutcomeBadge outcome={journey.outcome} t={t} appeal={onAppeal} className="mt-2 self-start" />
      {!uncertain && journey.benefitRm !== null && (
        <div className="mt-3">
          <p className={cn(figureClass, 'text-count')} data-testid={`received-${version}`}>
            {formatRinggit(journey.benefitRm, lang)}
          </p>
          {/* "Payment is not confirmed" only makes sense under an amount someone could be paid. */}
          {journey.benefitRm > 0 && <p className="text-caption text-ink-muted">{t('ending.modelledAid')}</p>}
        </div>
      )}
      <p className="mt-2.5 text-meta text-ink">
        {gotThrough
          ? t('ending.reachedAll', { total: journey.steps.length })
          : t('ending.stoppedAt', { n: last + 1, label: (lastStep && stepLabel(lastStep.label, lang)) || stopPlaceName(place, t) })}
      </p>
      {deciding?.text && (
        <div className="mt-2.5 border-t border-hairline pt-2.5" data-testid={`ending-reason-${version}`}>
          <p className="text-meta text-ink [overflow-wrap:anywhere]">{deciding.text}</p>
          {deciding.clauseRef && <ClauseTab clauseRef={deciding.clauseRef} t={t} className="mt-1.5" />}
        </div>
      )}
    </section>
  );
}
