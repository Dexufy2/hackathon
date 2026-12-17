import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@components/ui/button';
import type { WorldCitizen } from '../types';
import { citizenFacts, pickerComparison, pickerStake } from './citizenFacts';
import { GameCard } from './GameCard';
import { impactCounts } from './impact';
import { contrastingCitizens, helpedCitizens } from './journey';
import type { HudController } from './useHudController';
import { ChangeBadge, CitizenAvatar } from './WorldTags';

// The first card in Explore: docked over the live 3D town so the town is visible on Frame 1.
// Shows helped citizens first with an avatar badge, one-line outcome arc, and one-line stake.

interface CitizenSelectProps {
  hud: HudController;
  onBackToReport(): void;
  languageSwitch: ReactNode;
}

/** The citizen picker card, docked to the right so the live 3D town stays visible. */
export function CitizenSelect({ hud, onBackToReport, languageSwitch }: CitizenSelectProps) {
  const { world, t, state, choose } = hud;
  const { citizens, mode } = helpedCitizens(world);
  const contrasting = mode === 'newly_helped' ? contrastingCitizens(world) : [];
  const titleId = 'policy-world-select-title';
  const subtitleKey = mode === 'newly_helped' ? 'select.body' : mode === 'eligible' ? 'select.bodyEligible' : 'select.bodyFallback';
  const groupHeading = mode === 'fallback' ? t('select.all') : mode === 'newly_helped' ? t('select.changed') : t('select.helped');
  const totalCitizens = impactCounts(world).testedOriginal || world.citizens.length;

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
      <CitizenGroup heading={groupHeading} citizens={citizens} hud={hud} onChoose={choose} showChange={mode === 'newly_helped'} autofocusFirst testId="helped-citizen-list" />
      {contrasting.length > 0 && (
        <CitizenGroup
          heading={contrasting.some((c) => c.change === 'newly_blocked') ? t('select.newlyBlocked') : t('select.stillLeftOut')}
          citizens={contrasting}
          hud={hud}
          onChoose={choose}
          showChange
          autofocusFirst={false}
        />
      )}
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
  testId?: string;
}

/** One titled group of citizens. */
function CitizenGroup({ heading, citizens, hud, onChoose, showChange, autofocusFirst, testId }: CitizenGroupProps) {
  const { world, story, t, state } = hud;
  if (citizens.length === 0) return null;
  return (
    <section className="mb-4 last:mb-0">
      <h3 className="mb-2.5 flex items-baseline gap-2 text-title font-semibold">
        {heading}
        <span className="text-meta font-normal text-ink-muted tabular-nums">{citizens.length}</span>
      </h3>
      <ul data-testid={testId} className="grid grid-cols-1 gap-2">
        {citizens.map((citizen, index) => {
          const stake = pickerStake(citizen, t, state.lang);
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
                    {pickerComparison(citizen, t, state.lang)}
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
