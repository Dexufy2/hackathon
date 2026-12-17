import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@components/ui/button';
import type { WorldCitizen } from '../types';
import { citizenFacts } from './citizenFacts';
import { GameCard } from './GameCard';
import { helpedCitizens } from './journey';
import type { HudController } from './useHudController';
import { ChangeBadge } from './WorldTags';

// The first card in Explore: whose life the officer will live. Shows only citizens helped by the policy so the officer
// walks through real beneficiaries stop by stop.

interface CitizenSelectProps {
  hud: HudController;
  onBackToReport(): void;
  languageSwitch: ReactNode;
}

/** The citizen picker card. */
export function CitizenSelect({ hud, onBackToReport, languageSwitch }: CitizenSelectProps) {
  const { world, t, choose } = hud;
  const { citizens, mode } = helpedCitizens(world);
  const titleId = 'policy-world-select-title';
  const subtitleKey = mode === 'newly_helped' ? 'select.body' : mode === 'eligible' ? 'select.bodyEligible' : 'select.bodyFallback';
  const groupHeading = mode === 'fallback' ? t('select.all') : mode === 'newly_helped' ? t('select.changed') : t('select.helped');

  return (
    <GameCard
      labelledBy={titleId}
      header={(
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-[1_1_25rem]">
            <h2 id={titleId} className="text-section font-semibold">{t('select.title')}</h2>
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

/** One titled group of citizens, two to a row. */
function CitizenGroup({ heading, citizens, hud, onChoose, showChange, autofocusFirst }: CitizenGroupProps) {
  const { world, story, t, state } = hud;
  if (citizens.length === 0) return null;
  return (
    <section className="mb-6 last:mb-0">
      <h3 className="mb-2.5 flex items-baseline gap-2 text-title font-semibold">
        {heading}
        <span className="text-meta font-normal text-ink-muted tabular-nums">{citizens.length}</span>
      </h3>
      <ul data-testid="helped-citizen-list" className="grid grid-cols-1 gap-2 min-[56rem]:grid-cols-2">
        {citizens.map((citizen, index) => (
          <li key={citizen.id}>
            <button
              type="button"
              data-autofocus={autofocusFirst && index === 0 ? true : undefined}
              aria-label={t('select.play', { name: citizen.displayName })}
              onClick={() => onChoose(citizen.id)}
              className="flex h-full w-full flex-col items-start gap-1.5 rounded-control border border-hairline bg-panel px-3.5 py-3 text-left transition-colors hover:border-control hover:bg-panel-hover"
            >
              <span className="flex w-full flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-title font-semibold text-signboard">
                  {citizen.displayName}<ArrowRight className="size-4" aria-hidden="true" />
                </span>
                {showChange && <ChangeBadge change={citizen.change} t={t} />}
              </span>
              <span className="text-meta text-ink-muted">{citizenFacts(citizen, t, state.lang).join(' · ')}</span>
              <span className="text-caption text-ink-muted">{story.districtName(world, citizen.district, state.lang)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
