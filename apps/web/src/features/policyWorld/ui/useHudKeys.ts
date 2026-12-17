import { useEffect } from 'react';
import type { HudController } from './useHudController';

// The HUD's own keys: T switches the policy (and replays the same citizen), Esc closes what is open or pauses.
// The engine keeps WASD, the arrows and E, and must not bind T or Esc, or the two would fight over them.
// Keys typed into a field, or pressed with Ctrl, Alt or Meta, are left alone so browser shortcuts still work.

/** Listens on the window for T and Esc while enabled. */
export function useHudKeys(hud: HudController, enabled = true): void {
  const { state, toggleVersion, closeStop, closeTalk, pause, resume } = hud;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 't' && (state.screen === 'playing' || state.screen === 'ending')) {
        event.preventDefault();
        toggleVersion();
      } else if (key === 'escape') {
        event.preventDefault();
        if (state.openStop !== null) closeStop();
        else if (state.talkingTo) closeTalk();
        else if (state.screen === 'playing') pause();
        else if (state.screen === 'paused') resume();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, state.screen, state.openStop, state.talkingTo, toggleVersion, closeStop, closeTalk, pause, resume]);
}

/** Says whether a key went to a text field, where letters are typing, not commands. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
