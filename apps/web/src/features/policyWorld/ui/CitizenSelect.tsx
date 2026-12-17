import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import type { Lang, WorldCitizen, WorldData } from '../types';
import { citizenFacts, pickerComparison, pickerStake } from './citizenFacts';
import { GameCard } from './GameCard';
import { impactCounts } from './impact';
import { helpedCitizens } from './journey';
import type { HudController } from './useHudController';
import { isAppealStep } from './stepText';
import { ChangeBadge, CitizenAvatar, OutcomeBadge } from './WorldTags';

// The first card in Explore: docked over the live 3D town so the town is visible on Frame 1.
// With an amendment, three tabs sort the town by what the change did to each person: Gains aid, Loses aid and No
// change, each with its count, so the officer can pick a contrasting story (a loser as easily as a gainer). The
// first tab with anyone in it opens, and only the open tab's people are drawn. With no amendment there is one list:
// the citizens who can claim, or everyone with a plain note when no one can.

interface CitizenSelectProps {
  hud: HudController;
  onBackToReport(): void;
  languageSwitch: ReactNode;
}

type PickerTab = 'gains' | 'loses' | 'same';

const TABS: PickerTab[] = ['gains', 'loses', 'same'];

// Tab words live here until the data lane's helper and hudText keys land; both languages are kept together.
const TAB_WORDS: Record<Lang, Record<PickerTab, { label: string; empty: string }>> = {
  en: {
    gains: { label: 'Gains aid', empty: 'Nobody gains aid from the amendment.' },
    loses: { label: 'Loses aid', empty: 'Nobody loses aid under the amendment.' },
    same: { label: 'No change', empty: 'The amendment changes the result for everyone here.' },
  },
  ms: {
    gains: { label: 'Mendapat bantuan', empty: 'Tiada sesiapa yang mendapat bantuan daripada pindaan ini.' },
    loses: { label: 'Hilang bantuan', empty: 'Tiada sesiapa yang hilang bantuan di bawah pindaan ini.' },
    same: { label: 'Tiada perubahan', empty: 'Pindaan ini mengubah keputusan untuk semua orang di sini.' },
  },
};

/** Still left out first, as the most instructive contrast; then other changes; then those helped under both. */
const SAME_ORDER: Record<WorldCitizen['change'], number> = {
  same_blocked: 0,
  changed_other: 1,
  same_helped: 2,
  newly_helped: 3,
  newly_blocked: 3,
};

/** True when the claim this citizen reaches (amended first) rests on an appeal, so the card never sells it as sure. */
function claimsOnAppeal(citizen: WorldCitizen): boolean {
  const version = citizen.outcome.amended === 'eligible' ? 'amended' : citizen.outcome.original === 'eligible' ? 'original' : null;
  return version !== null && citizen.journey[version].steps.some(isAppealStep);
}

/** Splits the town into who the amendment helps, who it newly blocks, and everyone else, by its change tag. */
function pickerGroups(world: WorldData): Record<PickerTab, WorldCitizen[]> {
  const byName = [...world.citizens].sort((a, b) => a.displayName.localeCompare(b.displayName));
  return {
    gains: byName.filter((citizen) => citizen.change === 'newly_helped'),
    loses: byName.filter((citizen) => citizen.change === 'newly_blocked'),
    same: byName
      .filter((citizen) => citizen.change !== 'newly_helped' && citizen.change !== 'newly_blocked')
      .sort((a, b) => SAME_ORDER[a.change] - SAME_ORDER[b.change]),
  };
}

/** The citizen picker card, docked to the right so the live 3D town stays visible. */
export function CitizenSelect({ hud, onBackToReport, languageSwitch }: CitizenSelectProps) {
  const { world, t, state } = hud;
  const { mode } = helpedCitizens(world);
  const titleId = 'policy-world-select-title';
  const tabbed = world.hasAmendment;
  const subtitleKey = tabbed ? 'select.body' : mode === 'eligible' ? 'select.bodyEligible' : 'select.bodyFallback';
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
      {tabbed ? <TabbedPicker hud={hud} /> : <SingleList hud={hud} />}
    </GameCard>
  );
}

/** No amendment: the citizens who can claim, or everyone when no one can. */
function SingleList({ hud }: { hud: HudController }) {
  const { world, t } = hud;
  const { citizens, mode } = helpedCitizens(world);
  return (
    <section>
      <h3 className="mb-2.5 flex items-baseline gap-2 text-title font-semibold">
        {mode === 'fallback' ? t('select.all') : t('select.helped')}
        <span className="text-meta font-normal text-ink-muted tabular-nums">{citizens.length}</span>
      </h3>
      <CitizenList citizens={citizens} hud={hud} showChange={false} autofocusFirst testId="helped-citizen-list" />
    </section>
  );
}

/** With an amendment: Gains aid, Loses aid and No change, as a keyboard tab list. */
function TabbedPicker({ hud }: { hud: HudController }) {
  const { world, state } = hud;
  const groups = pickerGroups(world);
  const [tab, setTab] = useState<PickerTab>(() => TABS.find((key) => groups[key].length > 0) ?? 'gains');
  const tabRefs = useRef<Record<PickerTab, HTMLButtonElement | null>>({ gains: null, loses: null, same: null });
  const words = TAB_WORDS[state.lang];
  const citizens = groups[tab];

  /** Arrow keys, Home and End move between the tabs, as in any tab list. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.indexOf(tab);
    const next = event.key === 'ArrowRight' ? TABS[(index + 1) % TABS.length]
      : event.key === 'ArrowLeft' ? TABS[(index + TABS.length - 1) % TABS.length]
        : event.key === 'Home' ? TABS[0]
          : event.key === 'End' ? TABS[TABS.length - 1]
            : undefined;
    if (!next) return;
    event.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <>
      <div
        role="tablist"
        aria-label={state.lang === 'ms' ? 'Kesan pindaan' : 'What the amendment did'}
        onKeyDown={onKeyDown}
        className="mb-3 grid grid-cols-3 rounded-control border border-control bg-panel p-0.5"
      >
        {TABS.map((key) => {
          const selected = key === tab;
          return (
            <button
              key={key}
              ref={(node) => { tabRefs.current[key] = node; }}
              type="button"
              role="tab"
              id={`policy-world-tab-${key}`}
              aria-selected={selected}
              aria-controls="policy-world-tabpanel"
              tabIndex={selected ? 0 : -1}
              data-testid={`picker-tab-${key}`}
              onClick={() => setTab(key)}
              className={cn(
                'flex min-h-10 items-center justify-center gap-1.5 rounded-[4px] px-2 py-1.5 text-table font-semibold transition-colors',
                selected ? 'bg-signboard text-white' : 'text-ink hover:bg-panel-hover',
              )}
            >
              <span className="truncate">{words[key].label}</span>
              <span
                className={cn(
                  'rounded-tag px-1.5 text-caption tabular-nums',
                  selected ? 'bg-white/20 text-white' : 'bg-subtle text-ink-muted',
                )}
              >
                {groups[key].length}
              </span>
            </button>
          );
        })}
      </div>

      <div id="policy-world-tabpanel" role="tabpanel" aria-labelledby={`policy-world-tab-${tab}`}>
        {citizens.length === 0 ? (
          <p className="rounded-control border border-hairline bg-subtle px-3 py-2.5 text-body text-ink-muted">{words[tab].empty}</p>
        ) : (
          <CitizenList
            key={tab}
            citizens={citizens}
            hud={hud}
            showChange
            autofocusFirst
            testId={tab === 'gains' ? 'helped-citizen-list' : `${tab}-citizen-list`}
          />
        )}
      </div>
    </>
  );
}

interface CitizenListProps {
  citizens: WorldCitizen[];
  hud: HudController;
  showChange: boolean;
  autofocusFirst: boolean;
  testId?: string;
}

/** One column of citizen cards: avatar, name, outcome arc, the stake in one line, and the household facts. */
function CitizenList({ citizens, hud, showChange, autofocusFirst, testId }: CitizenListProps) {
  const { world, story, t, state, choose } = hud;
  return (
    <ul data-testid={testId} className="grid grid-cols-1 gap-2">
      {citizens.map((citizen, index) => {
        const stake = pickerStake(citizen, t, state.lang);
        return (
          <li key={citizen.id}>
            <button
              type="button"
              data-autofocus={autofocusFirst && index === 0 ? true : undefined}
              aria-label={t('select.play', { name: citizen.displayName })}
              onClick={() => choose(citizen.id)}
              className="flex h-full w-full items-start gap-3 rounded-control border border-hairline bg-panel px-3.5 py-3 text-left transition-colors hover:border-control hover:bg-panel-hover"
            >
              <CitizenAvatar id={citizen.id} name={citizen.displayName} className="mt-0.5" />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex w-full flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-title font-semibold text-signboard">
                    {citizen.displayName}<ArrowRight className="size-4" aria-hidden="true" />
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    {showChange && <ChangeBadge change={citizen.change} t={t} />}
                    {claimsOnAppeal(citizen) && <OutcomeBadge outcome="eligible" appeal t={t} />}
                  </span>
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
  );
}
