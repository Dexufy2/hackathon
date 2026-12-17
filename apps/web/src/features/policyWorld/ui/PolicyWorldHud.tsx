import type { ReactNode } from 'react';
import { Pause } from 'lucide-react';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import type { Lang } from '../types';
import { CitizenSelect } from './CitizenSelect';
import { EndingCard } from './EndingCard';
import { JourneyTracker } from './JourneyTracker';
import { PauseCard } from './PauseCard';
import { PolicyPanel } from './PolicyPanel';
import { StopCard } from './StopCard';
import { TownsfolkPanel } from './TownsfolkPanel';
import type { HudController } from './useHudController';
import { useHudKeys } from './useHudKeys';
import { KeyCap } from './WorldTags';

// Keep persistent controls beside the town so they cannot cover a player, marker or prompt.
interface PolicyWorldHudProps {
  hud: HudController;
  children?: ReactNode;
  onBackToReport(): void;
  /** Listen for Esc (and T on the ending card) on the window. Turn off only when the screen handles them itself. */
  handleKeys?: boolean;
  /** The engine listens for T in the town. Pass false when there is no engine, as in tests and previews. */
  engineHandlesT?: boolean;
  className?: string;
}

/** Draws every HUD piece for the current state. */
export function PolicyWorldHud({ hud, children, onBackToReport, handleKeys = true, engineHandlesT = true, className }: PolicyWorldHudProps) {
  useHudKeys(hud, handleKeys, engineHandlesT);
  const { world, state, t, player, setVersion, pause } = hud;
  const talkingTo = state.talkingTo ? world.citizens.find((citizen) => citizen.id === state.talkingTo) ?? null : null;
  const inTown = state.screen !== 'select';

  return (
    <div
      className={cn(
        'relative grid size-full min-h-0 font-ui text-ink',
        inTown && 'grid-rows-[auto_minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(21rem,31%)_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)]',
        className,
      )}
      data-testid="policy-world-hud"
    >
      {inTown && (
        <div className="flex min-h-0 flex-col gap-3">
          {state.screen === 'playing' && (
            <div className="flex flex-wrap items-center gap-2">
              <LanguageSwitch hud={hud} />
              <Button variant="outline" className="gap-1.5 px-2" onClick={pause}>
                <Pause aria-hidden="true" />
                {t('controls.pause')}
                <KeyCap className="ml-0.5">Esc</KeyCap>
              </Button>
            </div>
          )}
          <PolicyPanel world={world} version={state.version} lang={state.lang} t={t} onVersionChange={setVersion} className="shadow-none" />
          {player && <JourneyTracker hud={hud} player={player} className="min-h-0 overflow-y-auto shadow-none max-sm:max-h-32" />}
        </div>
      )}

      <div key="town" className="relative min-h-0 min-w-0 overflow-hidden rounded-panel border border-hairline">
        {children}
        {player && state.screen === 'playing' && state.openStop !== null && (
          <StopCard hud={hud} player={player} index={state.openStop} className="absolute top-4 right-4 max-h-[calc(100%-2rem)] max-w-[calc(100%-2rem)]" />
        )}
        {talkingTo && state.screen === 'playing' && state.openStop === null && (
          <TownsfolkPanel hud={hud} citizen={talkingTo} className="absolute top-4 right-4 max-h-[calc(100%-2rem)] max-w-[calc(100%-2rem)]" />
        )}
      </div>

      {state.screen === 'select' && <CitizenSelect hud={hud} onBackToReport={onBackToReport} languageSwitch={<LanguageSwitch hud={hud} />} />}
      {state.screen === 'paused' && <PauseCard hud={hud} onBackToReport={onBackToReport} />}
      {state.screen === 'ending' && player && <EndingCard hud={hud} player={player} onBackToReport={onBackToReport} />}
    </div>
  );
}

const LANGS: Lang[] = ['en', 'ms'];

/** English or Bahasa Malaysia for every HUD word, as a two-way switch. */
function LanguageSwitch({ hud }: { hud: HudController }) {
  const { state, t, setLang } = hud;
  return (
    <div role="radiogroup" aria-label={t('lang.label')} className="pointer-events-auto flex h-10 rounded-control border border-control bg-panel p-0.5 shadow-overlay">
      {LANGS.map((lang) => (
        <button
          key={lang}
          type="button"
          role="radio"
          aria-checked={state.lang === lang}
          lang={lang}
          onClick={() => setLang(lang)}
          className={cn(
            'rounded-[4px] px-2 text-table font-semibold transition-colors',
            state.lang === lang ? 'bg-signboard text-white' : 'text-ink hover:bg-panel-hover',
          )}
        >
          {t(lang === 'en' ? 'lang.en' : 'lang.ms')}
        </button>
      ))}
    </div>
  );
}
