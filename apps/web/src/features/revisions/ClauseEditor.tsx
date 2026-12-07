import { useId, type Ref } from 'react';
import { refineWords } from '@constants/copy';
import { cn } from '@utils/cn';

// The editable copy of a clause, "Your new wording": the policy face (Source Serif 17/26) in a white field with a
// control border, under the tab "Clause 10 · version 2 draft", so it reads as policy text being drafted rather than
// as policy already in force (that sits on policy paper above it). Wording taken from the AI's suggestion carries the
// line "Edited from a suggestion by AI. Not approved yet." until it becomes a version.

const MAX_CLAUSE = 4000;

interface ClauseEditorProps {
  clauseId: string;
  /** The version this draft will become, for the tab. */
  draftVersion: number;
  value: string;
  onChange: (value: string) => void;
  /** The wording came from the AI's suggestion. */
  fromAi?: boolean;
  /** Whether this clause's wording differs from its confirmed version. */
  modified?: boolean;
  /** Whether a modified clause was cleared to empty text. */
  empty?: boolean;
  /** Accessible label for the editor; defaults to "Your new wording". */
  label?: string;
  /** The field itself, for moving focus to it after "Edit it". */
  ref?: Ref<HTMLTextAreaElement>;
  className?: string;
}

/** Shows the clause's new wording as an editable serif field with its draft tab. */
export function ClauseEditor({
  clauseId,
  draftVersion,
  value,
  onChange,
  fromAi = false,
  modified = false,
  empty = false,
  label = refineWords.newWording,
  ref,
  className,
}: ClauseEditorProps) {
  const fieldId = useId();
  const tabId = useId();
  const noteId = useId();
  const frameTone = empty
    ? 'border-blocked'
    : modified
      ? 'border-signboard/70'
      : 'border-control';
  const tabTone = empty
    ? 'border-blocked bg-blocked-tint text-blocked'
    : modified
      ? 'border-signboard/70 bg-selected-soft text-signboard'
      : 'border-control bg-panel text-ink';

  return (
    <div className={cn('grid gap-1.5', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={fieldId} className="text-meta font-semibold text-ink-muted">
          {label}
        </label>
        <span className="text-caption tabular-nums text-ink-muted">{`${value.length} / ${MAX_CLAUSE}`}</span>
      </div>
      <div className="relative pt-3">
        <span
          id={tabId}
          className={cn(
            'absolute top-0 left-3 inline-flex h-5.5 items-center rounded-tag border px-2 text-caption font-semibold whitespace-nowrap transition-colors',
            tabTone,
          )}
        >
          {refineWords.draftTab(clauseId, draftVersion)}
        </span>
        <textarea
          id={fieldId}
          ref={ref}
          rows={7}
          maxLength={MAX_CLAUSE}
          value={value}
          aria-invalid={empty || undefined}
          aria-describedby={fromAi ? `${tabId} ${noteId}` : tabId}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            'block w-full resize-y rounded-control border bg-panel px-4 pt-5 pb-3.5 font-policy text-policy text-ink transition-colors hover:border-ink/50',
            frameTone,
          )}
        />
      </div>
      {fromAi && (
        <p id={noteId} className="text-meta text-draft-violet">
          {refineWords.editedFromAi}
        </p>
      )}
    </div>
  );
}
