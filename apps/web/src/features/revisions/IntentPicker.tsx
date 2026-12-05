import { useId } from 'react';
import { Check } from 'lucide-react';
import type { ChangeIntent } from '@civic/core';
import { changeIntentWords, refineWords, retestWords } from '@constants/copy';

// What a clause change should do, in the API's three intents: add another way to complete a step, change who
// qualifies, or make the wording clearer. Refine asks with checkboxes (at least one is needed) and an optional note of
// up to 500 characters; Retest shows the same answer read-only.

const INTENTS: ChangeIntent[] = ['add_route', 'change_eligibility', 'clarify_wording'];
const MAX_NOTE = 500;

interface IntentPickerProps {
  chosen: ChangeIntent[];
  note: string;
  onChosenChange: (chosen: ChangeIntent[]) => void;
  onNoteChange: (note: string) => void;
  disabled?: boolean;
  className?: string;
}

/** Asks "What should this change do?" with the three intents as checkboxes, then an optional note. */
export function IntentPicker({ chosen, note, onChosenChange, onNoteChange, disabled = false, className }: IntentPickerProps) {
  const noteId = useId();

  /** Ticks or unticks one intent, keeping the API's order. */
  const toggle = (intent: ChangeIntent, on: boolean) => {
    onChosenChange(INTENTS.filter((candidate) => (candidate === intent ? on : chosen.includes(candidate))));
  };

  return (
    <fieldset disabled={disabled} className={['rounded-control border border-hairline px-3 pt-1 pb-3', className].filter(Boolean).join(' ')}>
      <legend className="px-1 text-table font-semibold text-ink">{refineWords.intentQuestion}</legend>
      <div className="grid">
        {INTENTS.map((intent) => (
          <label key={intent} className="flex min-h-8 cursor-pointer items-center gap-2 text-table text-ink">
            <input
              type="checkbox"
              checked={chosen.includes(intent)}
              onChange={(event) => toggle(intent, event.target.checked)}
              className="size-4 shrink-0 accent-signboard"
            />
            {changeIntentWords[intent]}
          </label>
        ))}
      </div>
      <label htmlFor={noteId} className="mt-2 block text-meta font-semibold text-ink-muted">
        {refineWords.noteLabel}
      </label>
      <textarea
        id={noteId}
        rows={2}
        maxLength={MAX_NOTE}
        value={note}
        onChange={(event) => onNoteChange(event.target.value)}
        className="mt-1 w-full resize-y rounded-control border border-control bg-panel px-3 py-2 text-table text-ink"
      />
    </fieldset>
  );
}

interface IntentSummaryProps {
  chosen: ChangeIntent[];
  note?: string;
  className?: string;
}

/** Shows what the change was meant to do, read-only: the chosen intents with a tick, and the note. */
export function IntentSummary({ chosen, note, className }: IntentSummaryProps) {
  return (
    <div className={className}>
      <p className="text-table font-semibold text-ink">{refineWords.intentQuestion}</p>
      <ul className="mt-1 grid gap-0.5">
        {chosen.map((intent) => (
          <li key={intent} className="flex items-center gap-2 text-table text-ink">
            <Check aria-hidden="true" className="size-4 shrink-0 text-signboard" />
            {changeIntentWords[intent]}
          </li>
        ))}
      </ul>
      {note && (
        <p className="mt-1.5 text-table text-ink-muted">
          <span className="font-semibold">{`${retestWords.note}: `}</span>
          {note}
        </p>
      )}
    </div>
  );
}
