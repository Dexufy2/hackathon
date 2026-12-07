import { useId, useRef, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import type { Clause, ClauseId } from '@civic/core';
import { Button } from '@components/ui/button';
import { words } from '@constants/copy';
import { cn } from '@utils/cn';
import { refineWorkbenchWords } from './refineLocalCopy';
import { useRevealMotion } from './useRefineMotion';

// Inline expandable Policy Clauses Picker: lets a policy officer search all other clauses in the current
// version by clause number or wording and toggle multiple clauses into the same draft version in one sweep.

interface ClausePickerDrawerProps {
  id: string;
  draftVersion: number;
  otherClauses: Clause[];
  addedIds: Set<ClauseId>;
  onAdd: (clause: Clause) => void;
  onRemove: (clauseId: ClauseId) => void;
  onClose: () => void;
}

/** Expandable searchable clause browser for adding or removing clauses from the draft version. */
export function ClausePickerDrawer({
  id,
  draftVersion,
  otherClauses,
  addedIds,
  onAdd,
  onRemove,
  onClose,
}: ClausePickerDrawerProps) {
  const [query, setQuery] = useState('');
  const searchId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  useRevealMotion(drawerRef, true, { fromY: -8, duration: 0.22 });

  const trimmed = query.trim().toLowerCase();
  const matches = trimmed
    ? otherClauses.filter(
        (candidate) =>
          candidate.id.toLowerCase().includes(trimmed) || candidate.text.toLowerCase().includes(trimmed),
      )
    : otherClauses;

  return (
    <div
      id={id}
      ref={drawerRef}
      role="region"
      aria-label={refineWorkbenchWords.pickerTitle(draftVersion)}
      className="mt-3 rounded-control border border-signboard/35 bg-panel p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-table font-semibold text-ink">{refineWorkbenchWords.pickerTitle(draftVersion)}</h4>
          <p className="mt-0.5 text-meta text-ink-muted">{refineWorkbenchWords.pickerHint}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {refineWorkbenchWords.closePicker}
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={searchId} className="sr-only">
            {refineWorkbenchWords.pickerSearchLabel}
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
          />
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder={refineWorkbenchWords.pickerSearchPlaceholder}
            onChange={(event) => setQuery(event.target.value)}
            className="h-9 w-full rounded-control border border-control bg-panel pr-8 pl-9 text-table text-ink placeholder:text-ink-muted/80"
          />
          {query && (
            <button
              type="button"
              aria-label={refineWorkbenchWords.pickerClearSearch}
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-1.5 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-tag text-ink-muted hover:bg-subtle hover:text-ink"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          )}
        </div>
        <span className="text-meta tabular-nums text-ink-muted">
          {refineWorkbenchWords.pickerCount(matches.length, otherClauses.length)}
        </span>
      </div>

      {matches.length === 0 ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-control border border-hairline bg-subtle/60 px-3.5 py-3">
          <p className="text-meta text-ink-muted">{refineWorkbenchWords.pickerNoMatch(query.trim())}</p>
          <Button type="button" variant="ghost" size="sm" onClick={() => setQuery('')}>
            {refineWorkbenchWords.pickerClearSearch}
          </Button>
        </div>
      ) : (
        <ul className="mt-3 grid max-h-[272px] gap-2 overflow-y-auto pr-0.5">
          {matches.map((candidate) => {
            const added = addedIds.has(candidate.id);
            return (
              <li
                key={candidate.id}
                className={cn(
                  'flex flex-wrap items-start justify-between gap-3 rounded-control border px-3 py-2.5 transition-colors sm:flex-nowrap',
                  added
                    ? 'border-signboard/50 bg-selected-soft'
                    : 'border-hairline bg-panel hover:border-control hover:bg-panel-hover',
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-5 items-center rounded-tag border border-quote-frame/60 bg-clause-tab px-1.5 text-caption font-semibold tabular-nums text-ink">
                      {`${words.clause} ${candidate.id}`}
                    </span>
                    {candidate.page !== undefined && (
                      <span className="text-caption tabular-nums text-ink-muted">
                        {refineWorkbenchWords.pageMeta(candidate.page)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 font-policy text-policy-compact text-ink">{candidate.text}</p>
                </div>
                <button
                  type="button"
                  aria-pressed={added}
                  aria-label={
                    added
                      ? refineWorkbenchWords.pickerRemoveAria(candidate.id)
                      : refineWorkbenchWords.pickerAddAria(candidate.id)
                  }
                  onClick={() => (added ? onRemove(candidate.id) : onAdd(candidate))}
                  className={cn(
                    'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-control border px-2.5 text-meta font-semibold transition-colors',
                    added
                      ? 'border-can/40 bg-can-tint text-can hover:border-blocked/40 hover:bg-blocked-tint hover:text-blocked'
                      : 'border-control bg-panel text-ink hover:border-signboard hover:bg-selected-soft hover:text-signboard',
                  )}
                >
                  {added ? (
                    <>
                      <Check aria-hidden="true" className="size-3.5" />
                      <span>{refineWorkbenchWords.pickerAdded}</span>
                    </>
                  ) : (
                    <>
                      <Plus aria-hidden="true" className="size-3.5" />
                      <span>{refineWorkbenchWords.pickerAdd}</span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
