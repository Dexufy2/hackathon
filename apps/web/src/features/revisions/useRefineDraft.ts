import { useState } from 'react';
import type { ChangeIntent, Clause, ClauseId, FixSuggestion } from '@civic/core';

// The officer's draft of a version change: the primary clause's new wording (it starts as a copy of the clause),
// optional additional clauses edited in the same version, what the change should do, an optional note, and the AI
// suggestion whose wording was taken, if any. It tells the screen whether anything changed and whether the draft is
// ready to become a version.

export interface ExtraClauseDraft {
  clauseId: ClauseId;
  original: string;
  text: string;
}

export interface RefineDraft {
  /** The issue's clause this draft started from, so a remembered reading job seeds only its own clause. */
  primaryClauseId?: ClauseId;
  text: string;
  intents: ChangeIntent[];
  note: string;
  /** The suggestion whose wording was put in the editor, so the version can be labelled as the AI's when it is used as is. */
  usedSuggestion?: FixSuggestion;
  /** Additional clauses edited in the same version alongside the issue's clause. */
  extraEdits?: ExtraClauseDraft[];
  /** Whether the primary clause's wording differs from its current confirmed text. */
  primaryChanged?: boolean;
}

export interface RefineDraftState {
  draft: RefineDraft;
  setText: (text: string) => void;
  setIntents: (intents: ChangeIntent[]) => void;
  setNote: (note: string) => void;
  /** Adds another clause from the policy so the officer can edit it in the same version. */
  addClause: (clause: Clause) => void;
  /** Updates the draft wording of an added clause. */
  setExtraText: (clauseId: ClauseId, text: string) => void;
  /** Removes an added clause from this draft. */
  removeClause: (clauseId: ClauseId) => void;
  /** Restores one clause's wording back to its confirmed version text. */
  resetClause: (clauseId: ClauseId) => void;
  /** Puts the suggestion's wording in the editor, and its intents when none are ticked yet. */
  takeSuggestion: (suggestion: FixSuggestion) => void;
  /** Puts the clause's own wording back and clears extra clauses, intents and note. */
  reset: () => void;
  /** Number of clauses whose trimmed wording differs from their confirmed text. */
  modifiedCount: number;
  /** Whether a modified clause was cleared to empty text. */
  hasEmptyChange: boolean;
  /** At least one clause's wording differs from its confirmed wording. */
  changed: boolean;
  /** Something was typed, added or ticked that a discard would lose. */
  touched: boolean;
  /** At least one clause changed, no changed wording is empty, and at least one intent is ticked. */
  ready: boolean;
}

/** Holds the draft for a clause whose current wording is original, starting from seed when one is given. */
export function useRefineDraft(clauseId: ClauseId, original: string, seed?: RefineDraft): RefineDraftState {
  const [draft, setDraft] = useState<RefineDraft>(() => seed ?? { primaryClauseId: clauseId, text: original, intents: [], note: '' });
  const wording = draft.text.trim();
  const primaryChanged = wording !== original.trim();
  const extras = draft.extraEdits ?? [];
  const changedExtras = extras.filter((extra) => extra.text.trim() !== extra.original.trim());
  const anyEmpty = (primaryChanged && wording === '') || changedExtras.some((extra) => extra.text.trim() === '');
  const modifiedCount = (primaryChanged ? 1 : 0) + changedExtras.length;
  const changed = modifiedCount > 0;

  return {
    draft: { ...draft, primaryClauseId: clauseId, primaryChanged },
    setText: (text) => setDraft((current) => ({ ...current, text })),
    setIntents: (intents) => setDraft((current) => ({ ...current, intents })),
    setNote: (note) => setDraft((current) => ({ ...current, note })),
    addClause: (clause) =>
      setDraft((current) => {
        const list = current.extraEdits ?? [];
        if (list.some((extra) => extra.clauseId === clause.id)) return current;
        return { ...current, extraEdits: [...list, { clauseId: clause.id, original: clause.text, text: clause.text }] };
      }),
    setExtraText: (targetId, text) =>
      setDraft((current) => ({
        ...current,
        extraEdits: (current.extraEdits ?? []).map((extra) => (extra.clauseId === targetId ? { ...extra, text } : extra)),
      })),
    removeClause: (targetId) =>
      setDraft((current) => ({
        ...current,
        extraEdits: (current.extraEdits ?? []).filter((extra) => extra.clauseId !== targetId),
      })),
    resetClause: (targetId) =>
      setDraft((current) => {
        if (targetId === clauseId) return { ...current, text: original, usedSuggestion: undefined };
        return {
          ...current,
          extraEdits: (current.extraEdits ?? []).map((extra) => (extra.clauseId === targetId ? { ...extra, text: extra.original } : extra)),
        };
      }),
    takeSuggestion: (suggestion) =>
      setDraft((current) => ({
        ...current,
        text: suggestion.newText,
        intents: current.intents.length > 0 ? current.intents : suggestion.suggestedIntents,
        usedSuggestion: suggestion,
      })),
    reset: () => setDraft({ primaryClauseId: clauseId, text: original, intents: [], note: '' }),
    modifiedCount,
    hasEmptyChange: anyEmpty,
    changed,
    touched: changed || extras.length > 0 || draft.intents.length > 0 || draft.note.trim() !== '',
    ready: changed && !anyEmpty && draft.intents.length > 0,
  };
}
