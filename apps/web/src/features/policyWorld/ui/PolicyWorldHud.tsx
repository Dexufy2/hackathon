import type { ReactNode } from 'react';
import { Maximize2, Minimize2, Pause } from 'lucide-react';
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
import { useSoundCues } from './useWorldSound';
import { SoundToggle } from './SoundToggle';
import { KeyCap } from './WorldTags';

// Keep persistent controls beside the town in normal mode, or pinned to the edges in fullscreen so the centre stays clear.
interface PolicyWorldHudProps {
  hud: HudController;
  children?: ReactNode;
  onBackToReport(): void;
  isFullscreen?: boolean;
  onToggleFullscreen?(): void;
  /** Listen for Esc (and T on the ending card) on the window. Turn off only when the screen handles them itself. */
  handleKeys?: boolean;
  /** The engine listens for T in the town. Pass false when there is no engine, as in tests and previews. */
  engineHandlesT?: boolean;
  /** The test citizen a "Play as" link opened the town with; their journey says which test citizen they are. */
  linkedCitizenId?: string;
  className?: string;
}

/** Draws every HUD piece for the current state. */
export function PolicyWorldHud({
  hud,
  children,
  onBackToReport,
  isFullscreen = false,
  onToggleFullscreen,
  handleKeys = true,
  engineHandlesT = true,
  linkedCitizenId,
  className,
}: PolicyWorldHudProps) {
  useHudKeys(hud, handleKeys, engineHandlesT);
  useSoundCues(hud);
  const { world, state, t, player, setVersion, pause } = hud;
  const talkingTo = state.talkingTo ? world.citizens.find((citizen) => citizen.id === state.talkingTo) ?? null : null;
  const inTown = state.screen !== 'select';

  const topActions = state.screen === 'playing' && (
    <div className={cn('flex flex-wrap items-center gap-2', isFullscreen && 'pointer-events-auto justify-end')}>
      <LanguageSwitch hud={hud} />
      <SoundToggle hud={hud} className={cn(isFullscreen && 'bg-panel/92 backdrop-blur-md')} />
      {onToggleFullscreen && (
        <Button
          type="button"
          variant="outline"
          aria-pressed={isFullscreen}
          data-testid="fullscreen-toggle"
          className={cn('gap-1.5 px-2.5', isFullscreen && 'bg-panel/92 backdrop-blur-md')}
          onClick={onToggleFullscreen}
        >
          {isFullscreen ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
          {t(isFullscreen ? 'controls.exitFullscreen' : 'controls.fullscreen')}
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        className={cn('gap-1.5 px-2', isFullscreen && 'bg-panel/92 backdrop-blur-md')}
        onClick={pause}
      >
        <Pause aria-hidden="true" />
        {t('controls.pause')}
        <KeyCap className="ml-0.5">Esc</KeyCap>
      </Button>
    </div>
  );

  return (
    <div
      className={cn(
        'group/world relative grid size-full min-h-0 font-ui text-ink [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-signboard',
        inTown && !isFullscreen && 'grid-rows-[auto_minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(21rem,31%)_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)]',
        className,
      )}
      lang={state.lang}
      data-testid="policy-world-hud"
      data-fullscreen={isFullscreen ? 'true' : 'false'}
    >
      {inTown && !isFullscreen && (
        <div className="flex min-h-0 flex-col gap-3 max-sm:gap-1.5" inert={state.screen !== 'playing'}>
          {topActions}
          <PolicyPanel world={world} version={state.version} lang={state.lang} t={t} onVersionChange={setVersion} className="shadow-none" />
          {player && (
            <JourneyTracker
              hud={hud}
              player={player}
              linkedCitizenId={linkedCitizenId}
              // The Play as line takes two more rows on a phone, so the panel grows to keep the next stop in view.
              className={cn('min-h-0 overflow-y-auto shadow-none', player.id === linkedCitizenId ? 'max-sm:max-h-44' : 'max-sm:max-h-32')}
            />
          )}
        </div>
      )}

      <div
        key="town"
        className={cn(
          'relative min-h-0 min-w-0 overflow-hidden',
          isFullscreen ? 'absolute inset-0 rounded-none border-0' : 'rounded-panel border border-hairline',
        )}
      >
        {inTown && <span role="status" className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-paper text-body group-has-[canvas]/world:hidden">{t('guide.loading')}</span>}
        {children}
        {player && state.screen === 'playing' && state.openStop !== null && (
          <StopCard
            hud={hud}
            player={player}
            index={state.openStop}
            className={cn(
              'absolute right-4 z-30 max-sm:fixed max-sm:inset-x-4 max-sm:mx-auto max-sm:top-[10dvh] max-sm:max-h-[80dvh] max-w-[calc(100%-2rem)]',
              isFullscreen ? 'top-[4.5rem] max-h-[calc(100%-5.5rem)]' : 'top-4 max-h-[calc(100%-2rem)]',
            )}
          />
        )}
        {talkingTo && state.screen === 'playing' && state.openStop === null && (
          <TownsfolkPanel
            hud={hud}
            citizen={talkingTo}
            className={cn(
              'absolute right-4 z-30 max-sm:fixed max-sm:inset-x-4 max-sm:mx-auto max-sm:top-[10dvh] max-sm:max-h-[80dvh] max-w-[calc(100%-2rem)]',
              isFullscreen ? 'top-[4.5rem] max-h-[calc(100%-5.5rem)]' : 'top-4 max-h-[calc(100%-2rem)]',
            )}
          />
        )}
      </div>

      {inTown && isFullscreen && (
        <>
          <div className="pointer-events-none max-sm:hidden absolute top-4 left-4 z-20 flex w-[min(21rem,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] flex-col gap-2.5">
            <PolicyPanel
              world={world}
              version={state.version}
              lang={state.lang}
              t={t}
              onVersionChange={setVersion}
              className="bg-panel/92 backdrop-blur-md"
            />
            {player && (
              <JourneyTracker
                hud={hud}
                player={player}
                linkedCitizenId={linkedCitizenId}
                className="min-h-0 max-h-[42vh] overflow-y-auto bg-panel/92 backdrop-blur-md"
              />
            )}
          </div>
          {topActions && (
            <div className="pointer-events-none absolute top-4 right-4 z-20">
              {topActions}
            </div>
          )}
        </>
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
