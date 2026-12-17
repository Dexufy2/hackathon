import { useId, type ReactNode } from 'react';
import { Pencil } from 'lucide-react';
import { words } from '@constants/copy';

// Marks content the AI proposed: a dashed violet frame and a visible "Suggested by AI" label. The dashed edge means
// "not yet a person's decision", even in greyscale print. Once a person approves it, the screen shows their approval instead.

interface AiSuggestionProps {
  children: ReactNode;
  /** Adds "Not approved yet" beside the label, for a suggestion waiting on the officer. */
  notApprovedYet?: boolean;
  /** The frame's label; "Suggested by AI" when left out (the Bahasa Malaysia report passes its own). */
  label?: string;
  className?: string;
}

/** Frames AI-proposed content with the "Suggested by AI" label, and "Not approved yet" when asked. */
export function AiSuggestion({ children, notApprovedYet = false, label = words.suggestedByAi, className }: AiSuggestionProps) {
  const labelId = useId();
  const noteId = useId();
  return (
    <div
      role="group"
      aria-labelledby={notApprovedYet ? `${labelId} ${noteId}` : labelId}
      className={['rounded-panel border-[1.5px] border-dashed border-violet-frame bg-violet-tint px-3.5 py-3', className].filter(Boolean).join(' ')}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span
          id={labelId}
          className="inline-flex h-6 items-center gap-1.5 rounded-tag border border-violet-frame bg-panel px-2 text-meta font-semibold whitespace-nowrap text-draft-violet"
        >
          <Pencil aria-hidden="true" className="size-4 shrink-0" />
          {label}
        </span>
        {notApprovedYet && (
          <span id={noteId} className="text-meta text-ink-muted">
            {words.notApprovedYet}
          </span>
        )}
      </div>
      <div className="mt-2.5">{children}</div>
    </div>
  );
}
