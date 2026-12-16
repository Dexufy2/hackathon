import { useId, useRef, useState } from 'react';
import { Hourglass } from 'lucide-react';
import type { FixSuggestion } from '@civic/core';
import { AiSuggestion } from '@components/AiSuggestion/AiSuggestion';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Button } from '@components/ui/button';
import { refineWords } from '@constants/copy';
import { MarkedWording } from './ClauseDiff';
import { ProblemLine } from './ProblemLine';
import { refineStepWords } from './revisionsCopy';
import { useRevealMotion } from './useRefineMotion';

// Where "Suggest a wording" answers: while the AI writes, a quiet line in the Suggested-by-AI frame; when it fails, the
// reason; when it arrives, the wording marked against the confirmed version it would replace (removed words struck
// through, added words underlined, as everywhere else), its expected effect and tradeoff, and "Use this wording",
// "Edit it" and "Dismiss". Dismiss asks first. Taking the suggestion over words the officer typed asks first too,
// since it replaces them.

/** The suggestion job as the screen shows it. */
export interface SuggestionView {
  status: 'idle' | 'running' | 'shown' | 'failed';
  suggestion?: FixSuggestion;
  /** Why it failed, already worded for the officer. */
  error?: string;
}

type Take = 'use' | 'edit';

interface SuggestionSlotProps {
  clauseId: string;
  view: SuggestionView;
  /** The confirmed wording the suggestion would replace, which its marks are against. */
  before: string;
  /** The confirmed version that wording is from. */
  fromVersion: number;
  /** Taking the suggestion would replace wording the officer typed, so ask first. */
  replacesTyping: boolean;
  /** Puts the wording in the editor; edit moves focus into the editor to change it. */
  onTake: (take: Take, suggestion: FixSuggestion) => void;
  onDismiss: () => void;
  className?: string;
}

/** Shows the suggestion job's line, its failure, or the suggestion with its three choices. */
export function SuggestionSlot({ clauseId, view, before, fromVersion, replacesTyping, onTake, onDismiss, className }: SuggestionSlotProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  useRevealMotion(slotRef, `${view.status}:${view.suggestion?.at ?? ''}`, { fromY: -6, duration: 0.22 });

  if (view.status === 'running') {
    return (
      <div ref={slotRef} className={className}>
        <AiSuggestion>
          <p role="status" className="flex items-start gap-2 text-table text-ink">
            <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-draft-violet animate-pulse" />
            <span>{refineWords.suggesting(clauseId)}</span>
          </p>
        </AiSuggestion>
      </div>
    );
  }
  if (view.status === 'failed') {
    return (
      <div ref={slotRef} className={className}>
        <ProblemLine live>{view.error}</ProblemLine>
      </div>
    );
  }
  if (view.status !== 'shown' || !view.suggestion) return null;
  return (
    <div ref={slotRef} className={className}>
      <ShownSuggestion
        suggestion={view.suggestion}
        before={before}
        fromVersion={fromVersion}
        replacesTyping={replacesTyping}
        onTake={onTake}
        onDismiss={onDismiss}
      />
    </div>
  );
}

interface ShownSuggestionProps extends Pick<SuggestionSlotProps, 'before' | 'fromVersion' | 'replacesTyping' | 'onTake' | 'onDismiss' | 'className'> {
  suggestion: FixSuggestion;
}

/** Shows the suggested wording with its changes marked, its expected effect and tradeoff, with Use this wording, Edit it
 * and Dismiss. */
function ShownSuggestion({ suggestion, before, fromVersion, replacesTyping, onTake, onDismiss, className }: ShownSuggestionProps) {
  const [asking, setAsking] = useState<Take | 'dismiss' | null>(null);
  const confirmId = useId();
  const useButton = useRef<HTMLButtonElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const dismissButton = useRef<HTMLButtonElement>(null);
  const returnTo = asking === 'dismiss' ? dismissButton : asking === 'edit' ? editButton : useButton;

  /** Takes the suggestion at once, or asks first when it would replace typed words. */
  const take = (how: Take) => {
    if (replacesTyping) setAsking(how);
    else onTake(how, suggestion);
  };

  const confirmWords =
    asking === 'dismiss'
      ? { title: refineWords.dismissTitle, body: refineWords.dismissBody, confirmLabel: refineWords.dismissConfirm }
      : { title: refineWords.replaceTitle, body: refineWords.replaceBody, confirmLabel: refineWords.replaceConfirm };

  return (
    <AiSuggestion notApprovedYet className={className}>
      <p className="text-meta font-semibold text-ink-muted">{refineStepWords.suggestedMarked(fromVersion)}</p>
      <MarkedWording before={before} after={suggestion.newText} fill className="mt-1 text-policy" />
      <dl className="mt-3 grid gap-1.5 text-table">
        <div>
          <dt className="inline font-semibold text-ink">{`${refineWords.expectedEffect}: `}</dt>
          <dd className="inline text-ink">{suggestion.expectedEffect}</dd>
        </div>
        <div>
          <dt className="inline font-semibold text-ink">{`${refineWords.tradeoff}: `}</dt>
          <dd className="inline text-ink">{suggestion.tradeoff}</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button ref={useButton} size="sm" aria-expanded={asking === 'use'} aria-controls={confirmId} onClick={() => take('use')}>
          {refineWords.useWording}
        </Button>
        <Button ref={editButton} size="sm" variant="outline" aria-expanded={asking === 'edit'} aria-controls={confirmId} onClick={() => take('edit')}>
          {refineWords.editIt}
        </Button>
        <Button
          ref={dismissButton}
          size="sm"
          variant="ghost"
          aria-expanded={asking === 'dismiss'}
          aria-controls={confirmId}
          className="underline underline-offset-3"
          onClick={() => setAsking('dismiss')}
        >
          {refineWords.dismiss}
        </Button>
      </div>
      <InlineConfirm
        id={confirmId}
        open={asking !== null}
        tone="destructive"
        returnFocusRef={returnTo}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          const chosen = asking;
          setAsking(null);
          if (chosen === 'dismiss') onDismiss();
          else if (chosen) onTake(chosen, suggestion);
        }}
        className="mt-3"
        {...confirmWords}
      />
    </AiSuggestion>
  );
}
