import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@utils/cn';
import { mount, worldSound, type WorldEngine } from './engine';
import { strings } from './story';
import { NextStopCue, PolicyWorldHud, useHudController } from './ui';
import { worldPalette } from './ui/palette';
import type { PolicyVersion, WorldData } from './types';

interface ExploreScreenProps {
  world: WorldData;
  onBack: () => void;
  /** Starts already playing this citizen, when a "Play as this citizen" link opened Explore. */
  initialPlayerId?: string;
}

interface AppliedJourney {
  engine: WorldEngine;
  playerId: string | null;
  version: PolicyVersion;
  ending: boolean;
}

/** The town canvas and the HUD that controls the current walk. */
export function ExploreScreen({ world, onBack, initialPlayerId }: ExploreScreenProps) {
  const hud = useHudController({ world, initialPlayerId });
  const { events, inputLocked, state: { playerId, version, screen } } = hud;
  const stageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState<{ world: WorldData; engine: WorldEngine } | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [theaterFallback, setTheaterFallback] = useState(false);
  const applied = useRef<AppliedJourney | null>(null);
  const engine = mounted?.world === world ? mounted.engine : null;
  const isFullscreen = nativeFullscreen || theaterFallback;

  // Sound plays only while this screen is up; the first key or click starts it (browser autoplay rules).
  useEffect(() => worldSound.attach(), []);

  useEffect(() => {
    const onFullscreenChange = () => {
      const active = document.fullscreenElement === stageRef.current;
      setNativeFullscreen(active);
      if (active) setTheaterFallback(false);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      setTheaterFallback(false);
      setNativeFullscreen(false);
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        try {
          await document.exitFullscreen();
        } catch {
          // Already exited or unsupported; local state is already cleared.
        }
      }
      return;
    }

    const stage = stageRef.current;
    if (stage && typeof stage.requestFullscreen === 'function') {
      try {
        await stage.requestFullscreen();
        if (document.fullscreenElement === stage) {
          setNativeFullscreen(true);
        } else {
          setTheaterFallback(true);
        }
        return;
      } catch {
        // Headless browsers and restricted iframes fall back to fixed theater mode.
      }
    }
    setTheaterFallback(true);
  }, [isFullscreen]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let live: WorldEngine | null = null;
    let cancelled = false;
    Promise.resolve()
      .then(() => mount(container, world, events))
      .then(
        (started) => {
          if (cancelled) {
            started.destroy();
            return;
          }
          started.setPaused(true);
          live = started;
          setMounted({ world, engine: started });
        },
        (error: unknown) => {
          if (!cancelled) setFailure(error instanceof Error ? error : new Error(String(error)));
        },
      );
    return () => {
      cancelled = true;
      live?.setPaused(true);
      live?.destroy();
    };
  }, [world, events]);

  useLayoutEffect(() => {
    if (!engine) return;
    const previous = applied.current?.engine === engine ? applied.current : null;
    const replaying = previous?.ending && previous.version !== version;
    if (playerId && (previous?.playerId !== playerId || replaying)) {
      engine.startJourney(playerId, version);
      containerRef.current?.focus();
    } else if (previous && previous.version !== version) {
      engine.setVersion(version);
    }
    applied.current = { engine, playerId, version, ending: screen === 'ending' };
    engine.setPaused(inputLocked);
  }, [engine, inputLocked, playerId, screen, version]);

  if (failure) throw failure;

  return (
    <div
      ref={stageRef}
      data-testid="policy-world-stage"
      className={cn(
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen w-screen rounded-none bg-slate-950 overflow-hidden'
          : 'relative flex-1 h-[calc(100dvh-5.5rem)] min-h-[calc(100vh-5.5rem)] w-full overflow-hidden rounded-xl',
      )}
    >
      <PolicyWorldHud
        hud={hud}
        onBackToReport={onBack}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
        linkedCitizenId={initialPlayerId}
      >
        <div
          ref={containerRef}
          tabIndex={-1}
          aria-label={strings(hud.state.lang)['step.description']}
          className="absolute inset-0 outline-none"
          style={{ backgroundColor: worldPalette.road.css }}
          data-testid="policy-world-canvas"
        />
        <NextStopCue
          engine={engine}
          active={screen === 'playing' && !inputLocked && playerId !== null}
          leftInset={isFullscreen ? 368 : undefined}
        />
      </PolicyWorldHud>
    </div>
  );
}
