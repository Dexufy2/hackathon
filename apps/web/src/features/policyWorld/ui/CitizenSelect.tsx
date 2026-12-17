import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@components/ui/button';
import type { Lang, WorldCitizen, WorldData } from '../types';
import { citizenFacts, formatRinggit } from './citizenFacts';
import { GameCard } from './GameCard';
import { helpedCitizens, journeyDifferences } from './journey';
import { stepReason } from './stepText';
import type { HudTranslate } from './storyAdapter';
import type { HudController } from './useHudController';
import { ChangeBadge, CitizenAvatar } from './WorldTags';

// The first card in Explore: docked over the live 3D town so the town is visible on Frame 1.
// Shows helped citizens first with an avatar badge, one-line outcome arc, and one-line stake.

interface CitizenSelectProps {
  hud: HudController;
  onBackToReport(): void;
  languageSwitch: ReactNode;
}

function outcomeArc(world: WorldData, citizen: WorldCitizen, t: HudTranslate, lang: Lang): string {
  const amendedRm = citizen.journey.amended.benefitRm;
  const originalRm = citizen.journey.original.benefitRm;
  const amendedEnd = citizen.outcome.amended === 'eligible' && amendedRm !== null && amendedRm > 0
    ? `${t('outcome.eligible')} ${formatRinggit(amendedRm, lang)}`
    : t(`outcome.${citizen.outcome.amended}`);

  if (!world.hasAmendment) {
    return citizen.outcome.original === 'eligible' && originalRm !== null && originalRm > 0
      ? `${t('outcome.eligible')} ${formatRinggit(originalRm, lang)}`
      : t(`outcome.${citizen.outcome.original}`);
  }
  return `${t(`outcome.${citizen.outcome.original}`)} → ${amendedEnd}`;
}

function citizenStake(citizen: WorldCitizen, lang: Lang): string | null {
  const diff = journeyDifferences(citizen)[0];
  const raw = diff?.original?.text ?? citizen.reason.original?.text;
  return raw ? stepReason(raw, lang) : null;
}

/** The citizen picker card, docked to the right so the live 3D town stays visible. */
export function CitizenSelect({ hud, onBackToReport, languageSwitch }: CitizenSelectProps) {
  const { world, t, state, choose } = hud;
  const { citizens, mode } = helpedCitizens(world);
  const titleId = 'policy-world-select-title';
  const subtitleKey = mode === 'newly_helped' ? 'select.body' : mode === 'eligible' ? 'select.bodyEligible' : 'select.bodyFallback';
  const groupHeading = mode === 'fallback' ? t('select.all') : mode === 'newly_helped' ? t('select.changed') : t('select.helped');
  const totalCitizens =
    world.totals.original.eligible +
    world.totals.original.blocked +
    world.totals.original.unclear +
    world.totals.original.notCovered || world.citizens.length;

  return (
    <GameCard
      dock="right"
      labelledBy={titleId}
      header={(
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-[1_1_20rem]">
            <p className="text-meta font-semibold text-signboard">
              {world.policyTitle} · {state.lang === 'ms' ? `${totalCitizens} warga ujian tinggal di sini` : `${totalCitizens} test citizens live here`}
            </p>
            <h2 id={titleId} className="mt-0.5 text-section font-semibold">{t('select.title')}</h2>
            <p className="mt-1 max-w-[68ch] text-body text-ink-muted">{t(subtitleKey)}</p>
          </div>
          {languageSwitch}
        </div>
      )}
      actions={(
        <>
          <span role="status" className="mr-auto text-meta text-ink-muted group-has-[canvas]/world:hidden">{t('guide.loading')}</span>
          <Button variant="outline" onClick={onBackToReport}>{t('pause.back')}</Button>
        </>
      )}
    >
      <p className="mb-3 rounded-control border border-hairline bg-subtle px-3 py-2 text-meta text-ink-muted">
        {t('intro.body')}
      </p>
      <CitizenGroup heading={groupHeading} citizens={citizens} hud={hud} onChoose={choose} showChange={mode === 'newly_helped'} autofocusFirst />
    </GameCard>
  );
}

interface CitizenGroupProps {
  heading: string;
  citizens: WorldCitizen[];
  hud: HudController;
  onChoose(citizenId: string): void;
  showChange: boolean;
  autofocusFirst: boolean;
}

/** One titled group of citizens. */
function CitizenGroup({ heading, citizens, hud, onChoose, showChange, autofocusFirst }: CitizenGroupProps) {
  const { world, story, t, state } = hud;
  if (citizens.length === 0) return null;
  return (
    <section className="mb-4 last:mb-0">
      <h3 className="mb-2.5 flex items-baseline gap-2 text-title font-semibold">
        {heading}
        <span className="text-meta font-normal text-ink-muted tabular-nums">{citizens.length}</span>
      </h3>
      <ul data-testid="helped-citizen-list" className="grid grid-cols-1 gap-2">
        {citizens.map((citizen, index) => {
          const stake = citizenStake(citizen, state.lang);
          return (
            <li key={citizen.id}>
              <button
                type="button"
                data-autofocus={autofocusFirst && index === 0 ? true : undefined}
                aria-label={t('select.play', { name: citizen.displayName })}
                onClick={() => onChoose(citizen.id)}
                className="flex h-full w-full items-start gap-3 rounded-control border border-hairline bg-panel px-3.5 py-3 text-left transition-colors hover:border-control hover:bg-panel-hover"
              >
                <CitizenAvatar id={citizen.id} name={citizen.displayName} className="mt-0.5" />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-title font-semibold text-signboard">
                      {citizen.displayName}<ArrowRight className="size-4" aria-hidden="true" />
                    </span>
                    {showChange && <ChangeBadge change={citizen.change} t={t} />}
                  </span>
                  <span className="text-meta font-semibold text-ink">
                    {outcomeArc(world, citizen, t, state.lang)}
                  </span>
                  {stake && (
                    <span className="line-clamp-1 text-caption text-ink-muted">
                      {stake}
                    </span>
                  )}
                  <span className="text-caption text-ink-muted">
                    {citizenFacts(citizen, t, state.lang).join(' · ')} · {story.districtName(world, citizen.district, state.lang)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
