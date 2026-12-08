import { useId } from 'react';
import { Check } from 'lucide-react';
import type { ChangeIntent } from '@civic/core';
import { changeIntentWords, refineWords, retestWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { refineWorkbenchWords } from './refineLocalCopy';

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

/** Asks "What should this change do?" with tactile selectable intent cards and an optional note. */
export function IntentPicker({ chosen, note, onChosenChange, onNoteChange, disabled = false, className }: IntentPickerProps) {
  const noteId = useId();

  /** Ticks or unticks one intent, keeping the API's order. */
  const toggle = (intent: ChangeIntent, on: boolean) => {
    onChosenChange(INTENTS.filter((candidate) => (candidate === intent ? on : chosen.includes(candidate))));
  };

  return (
    <div className={cn('border-t border-hairline pt-5', className)}>
      <fieldset disabled={disabled}>
        <legend className="text-table font-semibold text-ink">{refineWords.intentQuestion}</legend>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {INTENTS.map((intent) => {
            const checked = chosen.includes(intent);
            return (
              <label
                key={intent}
                className={cn(
                  'flex min-h-11 cursor-pointer items-start gap-2.5 rounded-control border px-3 py-2.5 text-meta leading-snug transition-colors',
                  checked
                    ? 'border-signboard bg-selected-soft font-semibold text-ink'
                    : 'border-hairline bg-subtle/50 text-ink hover:border-control hover:bg-panel-hover',
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(event) => toggle(intent, event.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-signboard"
                />
                <span>{changeIntentWords[intent]}</span>
              </label>
            );
          })}
        </div>
        <div className="mt-4 flex items-baseline justify-between gap-2">
          <label htmlFor={noteId} className="block text-meta font-semibold text-ink-muted">
            {refineWords.noteLabel}
          </label>
          <span className="text-caption tabular-nums text-ink-muted">
            {refineWorkbenchWords.noteCounter(note.length, MAX_NOTE)}
          </span>
        </div>
        <textarea
          id={noteId}
          rows={2}
          maxLength={MAX_NOTE}
          value={note}
          onChange={(event) => onNoteChange(event.target.value)}
          className="mt-1.5 w-full resize-y rounded-control border border-control bg-panel px-3 py-2 text-table text-ink transition-colors hover:border-ink/50"
        />
      </fieldset>
    </div>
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
    <div className={cn('rounded-control border border-hairline bg-subtle/50 px-3.5 py-3', className)}>
      <p className="text-table font-semibold text-ink">{refineWords.intentQuestion}</p>
      <ul className="mt-1.5 grid gap-1">
        {chosen.map((intent) => (
          <li key={intent} className="flex items-center gap-2 text-table text-ink">
            <Check aria-hidden="true" className="size-4 shrink-0 text-signboard" />
            {changeIntentWords[intent]}
          </li>
        ))}
      </ul>
      {note && (
        <p className="mt-2 border-t border-hairline pt-2 text-table text-ink-muted">
          <span className="font-semibold text-ink">{`${retestWords.note}: `}</span>
          {note}
        </p>
      )}
    </div>
  );
}
