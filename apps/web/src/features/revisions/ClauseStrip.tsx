import type { Ref } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import type { ClauseId } from '@civic/core';
import { words } from '@constants/copy';
import { cn } from '@utils/cn';
import { refineWorkbenchWords } from './refineLocalCopy';

// Top multi-clause workspace bar: shows every clause currently included in the draft version as a tactile pill
// with live Edited / Unchanged status, lets the officer jump directly to any clause card or remove an added
// clause, and surfaces an unmistakable "+ Add clause" trigger beside the pills.

export interface DraftClauseTab {
  clauseId: ClauseId;
  primary: boolean;
  modified: boolean;
  empty: boolean;
}

interface ClauseStripProps {
  draftVersion: number;
  clauses: DraftClauseTab[];
  activeClauseId: ClauseId;
  availableCount: number;
  pickerOpen: boolean;
  pickerId: string;
  addTriggerRef?: Ref<HTMLButtonElement>;
  onSelectClause: (clauseId: ClauseId) => void;
  onRemoveClause: (clauseId: ClauseId) => void;
  onTogglePicker: () => void;
}

/** Shows the draft version's included clauses as interactive pills alongside the "+ Add clause" trigger. */
export function ClauseStrip({
  draftVersion,
  clauses,
  activeClauseId,
  availableCount,
  pickerOpen,
  pickerId,
  addTriggerRef,
  onSelectClause,
  onRemoveClause,
  onTogglePicker,
}: ClauseStripProps) {
  const modifiedCount = clauses.filter((item) => item.modified).length;
  const hasOtherClauses = availableCount > 0 || clauses.length > 1;

  return (
    <div className="flex flex-col gap-3 border-b border-hairline pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <h3 className="text-table font-semibold text-ink">{refineWorkbenchWords.clausesHeading(draftVersion)}</h3>
          <p className="text-meta tabular-nums text-ink-muted">
            {refineWorkbenchWords.clausesSummary(clauses.length, modifiedCount)}
          </p>
        </div>
        {hasOtherClauses && (
          <button
            ref={addTriggerRef}
            type="button"
            aria-expanded={pickerOpen}
            aria-controls={pickerId}
            onClick={onTogglePicker}
            className={cn(
              'inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-control border px-3 text-meta font-semibold transition-colors',
              pickerOpen
                ? 'border-signboard bg-signboard text-panel hover:bg-signboard-hover'
                : 'border-signboard/45 bg-panel text-signboard hover:border-signboard hover:bg-selected-soft',
            )}
          >
            <Plus aria-hidden="true" className="size-3.5 shrink-0" />
            <span>{refineWorkbenchWords.addClauseButton(availableCount)}</span>
            {pickerOpen ? (
              <ChevronUp aria-hidden="true" className="size-3.5 shrink-0" />
            ) : (
              <ChevronDown aria-hidden="true" className="size-3.5 shrink-0" />
            )}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2" role="list" aria-label={refineWorkbenchWords.clausesHeading(draftVersion)}>
        {clauses.map((item) => (
          <ClausePill
            key={item.clauseId}
            item={item}
            active={item.clauseId === activeClauseId}
            onSelect={() => onSelectClause(item.clauseId)}
            onRemove={() => onRemoveClause(item.clauseId)}
          />
        ))}
      </div>
    </div>
  );
}

interface ClausePillProps {
  item: DraftClauseTab;
  active: boolean;
  onSelect: () => void;
  onRemove: () => void;
}

/** One included clause pill: displays clause id, live status indicator, jump button, and optional remove action. */
function ClausePill({ item, active, onSelect, onRemove }: ClausePillProps) {
  const statusDotClass = item.empty
    ? 'bg-blocked'
    : item.modified
      ? 'bg-can'
      : 'bg-control/60';

  return (
    <div
      role="listitem"
      className={cn(
        'inline-flex items-center rounded-control border text-meta transition-colors',
        active
          ? 'border-signboard bg-selected-soft text-ink'
          : 'border-hairline bg-panel text-ink hover:border-control',
      )}
    >
      <button
        type="button"
        aria-label={refineWorkbenchWords.clauseJumpAria(item.clauseId, item.modified)}
        aria-pressed={active}
        onClick={onSelect}
        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-l-control px-2.5 text-left font-semibold"
      >
        <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', statusDotClass)} />
        <span className="tabular-nums">{`${words.clause} ${item.clauseId}`}</span>
        {item.modified && !item.empty && (
          <span className="inline-flex items-center gap-0.5 rounded-tag bg-can-tint px-1.5 py-0.5 text-caption font-semibold text-can">
            <Check aria-hidden="true" className="size-3" />
            {refineWorkbenchWords.editedBadge}
          </span>
        )}
        {item.empty && (
          <span className="rounded-tag bg-blocked-tint px-1.5 py-0.5 text-caption font-semibold text-blocked">
            {refineWorkbenchWords.emptyBadge}
          </span>
        )}
      </button>
      {!item.primary && (
        <button
          type="button"
          aria-label={refineWorkbenchWords.clausePillRemoveAria(item.clauseId)}
          onClick={onRemove}
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-r-control border-l border-hairline text-ink-muted transition-colors hover:bg-blocked-tint hover:text-blocked"
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}
    </div>
  );
}
