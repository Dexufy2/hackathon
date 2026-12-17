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

// The HUD laid over the Phaser canvas. Place it inside the canvas's positioned container: it fills it, lets clicks
// through to the town except on its own panels, and lays out for a play area 1,000 to 1,200 px wide (the workspace
// beside the step rail at 1280 and 1440). Top left: the policy switch and the journey line. Top right: language and
// pause. Right: the stop card or a neighbour's conversation. Centre: the select, pause and ending cards.

interface PolicyWorldHudProps {
  hud: HudController;
  onBackToReport(): void;
  /** Listen for Esc (and T on the ending card) on the window. Turn off only when the screen handles them itself. */
  handleKeys?: boolean;
  /** The engine listens for T in the town. Pass false when there is no engine, as in tests and previews. */
  engineHandlesT?: boolean;
  className?: string;
}

/** Draws every HUD piece for the current state. */
export function PolicyWorldHud({ hud, onBackToReport, handleKeys = true, engineHandlesT = true, className }: PolicyWorldHudProps) {
  useHudKeys(hud, handleKeys, engineHandlesT);
  const { world, state, t, player, setVersion, pause } = hud;
  const talkingTo = state.talkingTo ? world.citizens.find((citizen) => citizen.id === state.talkingTo) ?? null : null;
  const inTown = state.screen !== 'select';

  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden font-ui text-ink', className)} data-testid="policy-world-hud">
      {inTown && (
        <div className="absolute top-4 left-4 flex max-h-[calc(100%-2rem)] w-[24.5rem] flex-col gap-3">
          <PolicyPanel world={world} version={state.version} lang={state.lang} t={t} onVersionChange={setVersion} />
          {player && <JourneyTracker hud={hud} player={player} className="min-h-0 overflow-y-auto" />}
        </div>
      )}

      {state.screen === 'playing' && (
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <LanguageSwitch hud={hud} />
          <Button variant="outline" className="pointer-events-auto gap-2 shadow-overlay" onClick={pause}>
            <Pause aria-hidden="true" />
            {t('controls.pause')}
            <KeyCap className="ml-0.5">Esc</KeyCap>
          </Button>
        </div>
      )}

      {player && state.screen === 'playing' && state.openStop !== null && (
        <StopCard hud={hud} player={player} index={state.openStop} className="absolute top-[4.5rem] right-4 max-h-[calc(100%-5.5rem)]" />
      )}
      {talkingTo && state.screen === 'playing' && state.openStop === null && (
        <TownsfolkPanel hud={hud} citizen={talkingTo} className="absolute top-[4.5rem] right-4 max-h-[calc(100%-5.5rem)]" />
      )}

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
            'rounded-[4px] px-3 text-table font-semibold transition-colors',
            state.lang === lang ? 'bg-signboard text-white' : 'text-ink hover:bg-panel-hover',
          )}
        >
          {t(lang === 'en' ? 'lang.en' : 'lang.ms')}
        </button>
      ))}
    </div>
  );
}
