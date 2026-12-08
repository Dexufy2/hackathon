import { useRef, type Ref } from 'react';
import { AlertCircle, Check, RotateCcw, Sparkles, X } from 'lucide-react';
import type { ClauseId, FixSuggestion } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { Button } from '@components/ui/button';
import { refineWords, words } from '@constants/copy';
import { cn } from '@utils/cn';
import { ClauseDiff } from './ClauseDiff';
import { ClauseEditor } from './ClauseEditor';
import { refineWorkbenchWords } from './refineLocalCopy';
import { refineStepWords } from './revisionsCopy';
import { SuggestionSlot, type SuggestionView } from './SuggestionSlot';
import { useRevealMotion } from './useRefineMotion';

// One clause's frameless drafting section inside the Refine workbench: a metadata header naming the clause once, with
// the inline "Suggest a wording" trigger (for the issue's primary clause), then the confirmed wording beside the editor
// on desktop (stacking on narrower viewports). The confirmed wording marks the change as the officer types (removed
// words struck through, added words underlined), so the clause is never shown as two walls of text to compare by eye.
// The header already names the clause and page, so the wording box carries no second tab. A suggestion is marked
// against the confirmed wording too, so while it shows over an untouched draft the plain confirmed wording above it is
// left out: the marked suggestion already holds every word of it.

interface PrimaryAiProps {
  suggestion: SuggestionView;
  taken: boolean;
  replacesTyping: boolean;
  fromAi: boolean;
  onSuggest: () => void;
  onTake: (how: 'use' | 'edit', chosen: FixSuggestion) => void;
  onDismissSuggestion: () => void;
}

interface ClauseRevisionCardProps {
  clauseId: ClauseId;
  page?: number;
  baseVersion: number;
  draftVersion: number;
  originalText: string;
  draftText: string;
  primary: boolean;
  active: boolean;
  animateOnMount?: boolean;
  editorRef?: Ref<HTMLTextAreaElement>;
  suggestRef?: Ref<HTMLButtonElement>;
  onFocusCard: () => void;
  onChangeText: (value: string) => void;
  onResetWording: () => void;
  onRemove?: () => void;
  ai?: PrimaryAiProps;
}

/** Shows one clause's confirmed wording beside its editable draft wording and inline per-clause actions. */
export function ClauseRevisionCard({
  clauseId,
  page,
  baseVersion,
  draftVersion,
  originalText,
  draftText,
  primary,
  active,
  animateOnMount = false,
  editorRef,
  suggestRef,
  onFocusCard,
  onChangeText,
  onResetWording,
  onRemove,
  ai,
}: ClauseRevisionCardProps) {
  const cardRef = useRef<HTMLElement>(null);
  useRevealMotion(cardRef, clauseId, { fromY: 10, duration: 0.24, skipInitial: !animateOnMount });

  const trimmed = draftText.trim();
  const modified = trimmed !== originalText.trim();
  const empty = modified && trimmed === '';
  const showingSuggestion = Boolean(ai && ai.suggestion.status === 'shown' && !ai.taken);

  return (
    <article
      ref={cardRef}
      data-clause-card={clauseId}
      data-active={active || undefined}
      onFocusCapture={onFocusCard}
      className="border-b border-hairline pb-6 last:border-b-0 last:pb-0"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-6 items-center rounded-tag border border-quote-frame/70 bg-clause-tab px-2 text-meta font-semibold tabular-nums text-ink">
            {`${words.clause} ${clauseId}`}
          </span>
          {page !== undefined && (
            <span className="text-meta tabular-nums text-ink-muted">{refineWorkbenchWords.pageMeta(page)}</span>
          )}
          <span className="rounded-tag bg-subtle px-2 py-0.5 text-caption font-semibold text-ink-muted">
            {primary ? refineWorkbenchWords.primaryBadge : refineWorkbenchWords.additionalBadge}
          </span>
          <ClauseStatusBadge modified={modified} empty={empty} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ai && (
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-draft-violet" />
              <ActionWithReason
                ref={suggestRef}
                label={refineWords.suggest}
                variant="secondary"
                size="sm"
                disabledReason={ai.suggestion.status === 'running' ? refineWords.suggestRunning : undefined}
                onClick={ai.onSuggest}
              />
            </div>
          )}
          {modified && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={refineWorkbenchWords.resetWordingAria(clauseId)}
              onClick={onResetWording}
              className="gap-1 text-ink-muted hover:text-ink"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              <span>{refineWorkbenchWords.resetWording}</span>
            </Button>
          )}
          {!primary && onRemove && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRemove}
              className="gap-1 text-ink-muted hover:bg-blocked-tint hover:text-blocked"
            >
              <X aria-hidden="true" className="size-3.5" />
              <span>{refineWords.removeClause(clauseId)}</span>
            </Button>
          )}
        </div>
      </header>

      <div className={cn('mt-3.5 grid grid-cols-1 gap-4', !showingSuggestion && 'lg:grid-cols-2 lg:items-start')}>
        {!(showingSuggestion && !modified) && (
          <div className="min-w-0">
            <p className="mb-1.5 text-meta font-semibold text-ink-muted">{refineStepWords.wordingOf(baseVersion, modified && !empty)}</p>
            <ClauseDiff
              clauseId={clauseId}
              page={page}
              before={originalText}
              after={empty ? originalText : draftText}
              fromVersion={baseVersion}
              toVersion={draftVersion}
              caption={null}
              fill
            />
          </div>
        )}

        <div className="min-w-0">
          {ai && (
            <SuggestionSlot
              clauseId={clauseId}
              view={ai.taken ? { status: 'idle' } : ai.suggestion}
              before={originalText}
              fromVersion={baseVersion}
              replacesTyping={ai.replacesTyping}
              onTake={ai.onTake}
              onDismiss={ai.onDismissSuggestion}
              className={showingSuggestion ? undefined : 'mb-3'}
            />
          )}

          {!showingSuggestion && (
            <ClauseEditor
              ref={editorRef}
              clauseId={clauseId}
              draftVersion={draftVersion}
              label={primary ? refineWords.newWording : refineWords.newWordingFor(clauseId)}
              value={draftText}
              onChange={onChangeText}
              fromAi={ai?.fromAi ?? false}
              modified={modified}
              empty={empty}
            />
          )}
        </div>
      </div>
    </article>
  );
}

/** Shows whether a clause's wording is edited, blank, or still identical to the confirmed version. */
function ClauseStatusBadge({ modified, empty }: { modified: boolean; empty: boolean }) {
  if (empty) {
    return (
      <span className="inline-flex items-center gap-1 rounded-tag bg-blocked-tint px-2 py-0.5 text-caption font-semibold text-blocked">
        <AlertCircle aria-hidden="true" className="size-3.5" />
        {refineWorkbenchWords.emptyBadge}
      </span>
    );
  }
  if (modified) {
    return (
      <span className="inline-flex items-center gap-1 rounded-tag bg-can-tint px-2 py-0.5 text-caption font-semibold text-can">
        <Check aria-hidden="true" className="size-3.5" />
        {refineWorkbenchWords.editedBadge}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-tag bg-subtle px-2 py-0.5 text-caption font-semibold text-ink-muted">
      {refineWorkbenchWords.unchangedBadge}
    </span>
  );
}
