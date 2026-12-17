import { useEffect } from 'react';
import type { HudController } from './useHudController';

// The HUD's own keys: T switches the policy, M opens or closes the town map, Esc closes what is open or pauses.
// The engine keeps WASD, the arrows and E, and must not bind T, M or Esc, or the two would fight over them.
// Keys typed into a field, or pressed with Ctrl, Alt or Meta, are left alone so browser shortcuts still work.

/** Listens on the window for T, M and Esc while enabled. */
export function useHudKeys(hud: HudController, enabled = true): void {
  const { state, toggleVersion, toggleMap, closeMap, closeDialogue, pause, resume, start } = hud;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.repeat || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 't' && state.screen === 'playing') {
        event.preventDefault();
        toggleVersion();
      } else if (key === 'm' && state.screen === 'playing') {
        event.preventDefault();
        toggleMap();
      } else if (key === 'escape') {
        event.preventDefault();
        if (state.mapOpen) closeMap();
        else if (state.talkingTo) closeDialogue();
        else if (state.screen === 'playing') pause();
        else if (state.screen === 'paused' || state.screen === 'outro') resume();
        else if (state.screen === 'intro') start();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, state.screen, state.mapOpen, state.talkingTo, toggleVersion, toggleMap, closeMap, closeDialogue, pause, resume, start]);
}

/** Says whether a key went to a text field, where letters are typing, not commands. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
