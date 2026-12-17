import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { mount, type WorldEngine } from './engine';
import { strings } from './story';
import { PolicyWorldHud, useHudController } from './ui';
import { worldPalette } from './ui/palette';
import type { PolicyVersion, WorldData } from './types';

interface ExploreScreenProps { world: WorldData; onBack: () => void }

interface AppliedJourney {
  engine: WorldEngine;
  playerId: string | null;
  version: PolicyVersion;
  ending: boolean;
}

/** The town canvas and the HUD that controls the current walk. */
export function ExploreScreen({ world, onBack }: ExploreScreenProps) {
  const hud = useHudController({ world });
  const { events, inputLocked, state: { playerId, version, screen } } = hud;
  const containerRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState<{ world: WorldData; engine: WorldEngine } | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const applied = useRef<AppliedJourney | null>(null);
  const engine = mounted?.world === world ? mounted.engine : null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let live: WorldEngine | null = null;
    let cancelled = false;
    mount(container, world, events).then(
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
      className="relative flex min-h-[560px] flex-1 overflow-hidden rounded-panel border border-hairline"
      style={{ height: 'calc(100dvh - 11rem)', backgroundColor: worldPalette.road.css }}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        aria-label={strings(hud.state.lang)['step.description']}
        className="absolute inset-0 outline-none"
        data-testid="policy-world-canvas"
      />
      <PolicyWorldHud hud={hud} onBackToReport={onBack} />
    </div>
  );
}
