import { useEffect } from 'react';
import type { HudController } from './useHudController';
import { worldSound } from '../engine';

// The HUD's own keys are Esc, which closes what is open or pauses, and N, which mutes or unmutes the sound. The engine owns WASD, the arrows, E, F and T, and
// reports T through GameEvents.onToggle. While a card is open the engine is paused and ignores T, so the HUD takes T
// on the ending card (replay under the other version). Without an engine (tests, previews) pass engineHandlesT false
// and the HUD takes T everywhere in the town.
// Keys typed into a field, or pressed with Ctrl, Alt or Meta, are left alone so browser shortcuts still work.

/** Listens on the window for Esc, and for T where the engine is not listening, while enabled. */
export function useHudKeys(hud: HudController, enabled = true, engineHandlesT = true): void {
  const { state, toggleVersion, closeStop, closeTalk, pause, resume } = hud;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      const hudTakesT = state.screen === 'ending' || (!engineHandlesT && state.screen === 'playing');
      if (key === 't' && hudTakesT) {
        event.preventDefault();
        toggleVersion();
      } else if (key === 'n') {
        event.preventDefault();
        worldSound.toggleMuted();
      } else if (key === 'enter' && state.screen === 'playing' && state.openStop !== null && !isInteractiveControl(event.target)) {
        event.preventDefault();
        closeStop();
      } else if (key === 'escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        event.preventDefault();
        if (state.openStop !== null) closeStop();
        else if (state.talkingTo) closeTalk();
        else if (state.screen === 'playing') pause();
        else if (state.screen === 'paused') resume();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, engineHandlesT, state.screen, state.openStop, state.talkingTo, toggleVersion, closeStop, closeTalk, pause, resume]);
}

/** Says whether a key went to a text field, where letters are typing, not commands. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Says whether Enter is already aimed at a focused button or link so we don't double-trigger it. */
function isInteractiveControl(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.closest('button, a, [role="button"]') !== null;
}
