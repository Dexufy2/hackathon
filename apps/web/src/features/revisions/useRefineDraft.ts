import { useState } from 'react';
import type { ChangeIntent, FixSuggestion } from '@civic/core';

// The officer's draft of one clause change: the new wording (it starts as a copy of the clause), what the change should
// do, an optional note, and the AI suggestion whose wording was taken, if any. It tells the screen whether the wording
// was changed (worth asking before it is lost) and whether the draft is ready to become a version.

export interface RefineDraft {
  text: string;
  intents: ChangeIntent[];
  note: string;
  /** The suggestion whose wording was put in the editor, so the version can be labelled as the AI's when it is used as is. */
  usedSuggestion?: FixSuggestion;
}

export interface RefineDraftState {
  draft: RefineDraft;
  setText: (text: string) => void;
  setIntents: (intents: ChangeIntent[]) => void;
  setNote: (note: string) => void;
  /** Puts the suggestion's wording in the editor, and its intents when none are ticked yet. */
  takeSuggestion: (suggestion: FixSuggestion) => void;
  /** Puts the clause's own wording back and clears the intents and note. */
  reset: () => void;
  /** The wording differs from the clause's. */
  changed: boolean;
  /** Something was typed or ticked that a discard would lose. */
  touched: boolean;
  /** The wording changed, is not empty, and at least one intent is ticked. */
  ready: boolean;
}

/** Holds the draft for a clause whose current wording is original, starting from seed when one is given. */
export function useRefineDraft(original: string, seed?: RefineDraft): RefineDraftState {
  const [draft, setDraft] = useState<RefineDraft>(() => seed ?? { text: original, intents: [], note: '' });
  const wording = draft.text.trim();
  const changed = wording !== original.trim();

  return {
    draft,
    setText: (text) => setDraft((current) => ({ ...current, text })),
    setIntents: (intents) => setDraft((current) => ({ ...current, intents })),
    setNote: (note) => setDraft((current) => ({ ...current, note })),
    takeSuggestion: (suggestion) =>
      setDraft((current) => ({
        ...current,
        text: suggestion.newText,
        intents: current.intents.length > 0 ? current.intents : suggestion.suggestedIntents,
        usedSuggestion: suggestion,
      })),
    reset: () => setDraft({ text: original, intents: [], note: '' }),
    changed,
    touched: changed || draft.intents.length > 0 || draft.note.trim() !== '',
    ready: changed && wording !== '' && draft.intents.length > 0,
  };
}
