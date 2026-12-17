import { useEffect, useRef, useSyncExternalStore } from 'react';
import { worldSound } from '../engine';
import type { WorldCitizen } from '../types';
import { journeyOf } from './journey';
import type { HudController } from './useHudController';

// The HUD's side of Policy World's sound: the muted switch (button and N key) and the cues the HUD knows about:
// a chime or a low tone when a stop's card opens, a whoosh when the policy switches, a fanfare on an ending where the
// citizen receives aid. Every call is a no-op unless the Explore screen has attached the sound (engine/audio.ts).

/** Whether sound is muted, and a function to flip it. */
export function useSoundMuted(): { muted: boolean; toggleMuted(): void } {
  const muted = useSyncExternalStore(worldSound.subscribe, worldSound.isMuted, worldSound.isMuted);
  return { muted, toggleMuted: worldSound.toggleMuted };
}

/** Whether the citizen receives aid under the journey just played: the same test the ending card uses. */
function receivesAid(player: WorldCitizen, version: HudController['state']['version']): boolean {
  const journey = journeyOf(player, version);
  return journey.outcome === 'eligible' && (journey.benefitRm ?? 1) > 0;
}

/** Plays the HUD's sound cues as the walk moves on. */
export function useSoundCues(hud: HudController): void {
  const { player, state: { openStop, version, screen } } = hud;
  const lastVersion = useRef(version);
  const lastScreen = useRef(screen);
  const lastStop = useRef(openStop);

  useEffect(() => {
    // Only a stop card opening sounds, not a version switch while one is open.
    const opened = openStop !== null && openStop !== lastStop.current;
    lastStop.current = openStop;
    if (!opened || !player) return;
    const result = journeyOf(player, version).steps[openStop]?.result;
    if (result === 'blocked') worldSound.blocked();
    else if (result === 'pass') worldSound.chime();
  }, [openStop, player, version]);

  useEffect(() => {
    if (lastVersion.current === version) return;
    lastVersion.current = version;
    if (screen === 'playing' || screen === 'ending') worldSound.whoosh(version);
  }, [screen, version]);

  useEffect(() => {
    const was = lastScreen.current;
    lastScreen.current = screen;
    if (screen === 'ending' && was !== 'ending' && player && receivesAid(player, version)) worldSound.fanfare();
  }, [screen, player, version]);
}
