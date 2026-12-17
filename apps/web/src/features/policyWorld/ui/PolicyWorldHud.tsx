import { useEffect, useRef, useState, type ReactNode } from 'react';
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

// Floating overlay HUD over the 3D town by default so the canvas fills the viewport. Top-left holds the policy
// switch and compact journey dots; top-right holds language, sound, full screen and pause.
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

  const prevVersion = useRef(state.version);
  const prevScreen = useRef(state.screen);
  const [versionToast, setVersionToast] = useState<string | null>(null);

  useEffect(() => {
    const switchedWhilePlaying =
      state.screen === 'playing' &&
      prevScreen.current === 'playing' &&
      prevVersion.current !== state.version;
    prevVersion.current = state.version;
    prevScreen.current = state.screen;
    if (!switchedWhilePlaying) return undefined;

    const msg = state.version === 'amended'
      ? (state.lang === 'ms' ? 'Polisi dipinda aktif — laluan dimulakan semula untuk membanding' : 'Amended policy active — walk restarted to compare')
      : (state.lang === 'ms' ? 'Polisi asal aktif — laluan dimulakan semula untuk membanding' : 'Original policy active — walk restarted to compare');
    setVersionToast(msg);
    const timer = window.setTimeout(() => setVersionToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [state.version, state.screen, state.lang]);

  const topActions = state.screen === 'playing' && (
    <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
      <LanguageSwitch hud={hud} />
      <SoundToggle hud={hud} className="bg-white/95 backdrop-blur-sm shadow-sm" />
      {onToggleFullscreen && (
        <Button
          type="button"
          variant="outline"
          aria-pressed={isFullscreen}
          data-testid="fullscreen-toggle"
          className="gap-1.5 bg-white/95 px-2.5 shadow-sm backdrop-blur-sm"
          onClick={onToggleFullscreen}
        >
          {isFullscreen ? <Minimize2 aria-hidden="true" className="size-4" /> : <Maximize2 aria-hidden="true" className="size-4" />}
          {t(isFullscreen ? 'controls.exitFullscreen' : 'controls.fullscreen')}
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        className="gap-1.5 bg-white/95 px-2 shadow-sm backdrop-blur-sm"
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
        'group/world relative size-full min-h-0 font-ui text-ink [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-signboard',
        className,
      )}
      lang={state.lang}
      data-testid="policy-world-hud"
      data-fullscreen={isFullscreen ? 'true' : 'false'}
    >
      <div
        key="town"
        className={cn(
          'relative size-full min-h-0 min-w-0 overflow-hidden',
          isFullscreen ? 'rounded-none border-0' : 'rounded-panel border border-hairline',
        )}
      >
        {inTown && <span role="status" className="pointer-events-none absolute inset-0 z-10 grid place-items-center bg-paper text-body group-has-[canvas]/world:hidden">{t('guide.loading')}</span>}
        {children}
        {player && state.screen === 'playing' && state.openStop !== null && (
          <StopCard
            hud={hud}
            player={player}
            index={state.openStop}
            className="absolute top-[4.25rem] right-3 z-30 max-h-[calc(100%-5rem)] max-w-[calc(100%-1.5rem)] max-sm:fixed max-sm:inset-x-4 max-sm:top-[10dvh] max-sm:mx-auto max-sm:max-h-[80dvh]"
          />
        )}
        {talkingTo && state.screen === 'playing' && state.openStop === null && (
          <TownsfolkPanel
            hud={hud}
            citizen={talkingTo}
            className="absolute top-[4.25rem] right-3 z-30 max-h-[calc(100%-5rem)] max-w-[calc(100%-1.5rem)] max-sm:fixed max-sm:inset-x-4 max-sm:top-[10dvh] max-sm:mx-auto max-sm:max-h-[80dvh]"
          />
        )}
      </div>

      {inTown && (
        <>
          <div
            inert={state.screen !== 'playing'}
            className={cn(
              'pointer-events-none max-sm:hidden absolute top-3 left-3 z-20 flex max-h-[calc(100%-1.5rem)] flex-col gap-2',
              // Bahasa Malaysia labels run longer ("Dasar yang dipinda"), so the panel widens instead of wrapping them.
              state.lang === 'ms' ? 'w-[min(23rem,calc(100%-2rem))]' : 'w-[min(20rem,calc(100%-2rem))]',
            )}
          >
            <PolicyPanel
              world={world}
              version={state.version}
              lang={state.lang}
              t={t}
              onVersionChange={setVersion}
              className="border-slate-200 bg-white/95 p-3.5 shadow-sm backdrop-blur-sm"
            />
            {player && (
              <JourneyTracker
                hud={hud}
                player={player}
                linkedCitizenId={linkedCitizenId}
                className="border-slate-200 bg-white/95 shadow-sm backdrop-blur-sm"
              />
            )}
          </div>
          {topActions && (
            <div className="pointer-events-none absolute top-3 right-3 z-20">
              {topActions}
            </div>
          )}
          {versionToast && state.screen === 'playing' && (
            <div
              role="status"
              data-testid="version-toast"
              className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 text-meta font-semibold whitespace-nowrap text-ink shadow-sm backdrop-blur-sm max-sm:hidden"
            >
              {versionToast}
            </div>
          )}
        </>
      )}

      {state.screen === 'select' && <CitizenSelect hud={hud} onBackToReport={onBackToReport} languageSwitch={<LanguageSwitch hud={hud} />} />}
      {state.screen === 'paused' && (
        <PauseCard
          hud={hud}
          onBackToReport={onBackToReport}
          isFullscreen={isFullscreen}
          onToggleFullscreen={onToggleFullscreen}
        />
      )}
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
