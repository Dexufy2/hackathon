import { useId, type Ref } from 'react';
import { refineWords } from '@constants/copy';

// The editable copy of a clause, "Your new wording": the policy face (Source Serif 17/26) in a white field with a
// control border, under the tab "Clause 10 · version 2 draft", so it reads as policy text being drafted rather than
// as policy already in force (that sits on policy paper above it). Wording taken from the AI's suggestion carries the
// line "Edited from a suggestion by AI. Not approved yet." until it becomes a version.

interface ClauseEditorProps {
  clauseId: string;
  /** The version this draft will become, for the tab. */
  draftVersion: number;
  value: string;
  onChange: (value: string) => void;
  /** The wording came from the AI's suggestion. */
  fromAi?: boolean;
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
  label = refineWords.newWording,
  ref,
  className,
}: ClauseEditorProps) {
  const fieldId = useId();
  const tabId = useId();
  const noteId = useId();
  return (
    <div className={['grid gap-1', className].filter(Boolean).join(' ')}>
      <label htmlFor={fieldId} className="text-meta font-semibold text-ink-muted">
        {label}
      </label>
      <div className="relative pt-3">
        <span
          id={tabId}
          className="absolute top-0 left-3 inline-flex h-5.5 items-center rounded-tag border border-control bg-panel px-2 text-caption font-semibold whitespace-nowrap text-ink"
        >
          {refineWords.draftTab(clauseId, draftVersion)}
        </span>
        <textarea
          id={fieldId}
          ref={ref}
          rows={5}
          maxLength={4000}
          value={value}
          aria-describedby={fromAi ? `${tabId} ${noteId}` : tabId}
          onChange={(event) => onChange(event.target.value)}
          className="block w-full resize-y rounded-control border border-control bg-panel px-4 pt-4.5 pb-3 font-policy text-policy text-ink"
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
