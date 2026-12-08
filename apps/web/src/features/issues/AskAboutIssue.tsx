import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, MessageSquareText } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { AiSuggestion } from '@components/AiSuggestion/AiSuggestion';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { issuesWords } from '@constants/copy';
import type { IssueAnswer } from '@domain/issues';
import { issuesUiWords } from './issuesCopy';

// "Ask about this issue", rendered as a calm soft-violet helper card at the bottom of the issue workspace so officers
// review the policy clause and affected citizens first. Expands smoothly into a grounded Q&A box + AI response thread.

const FIELD =
  'mt-1.5 block min-h-24 w-full resize-y rounded-control border border-control bg-panel px-3.5 py-2.5 text-body text-ink';

interface AskAboutIssueProps {
  draft: string;
  onDraftChange: (text: string) => void;
  onAsk: () => void;
  /** True while the question is with the AI. */
  asking: boolean;
  /** The question last sent, shown above its answer. */
  question?: string;
  answer?: IssueAnswer;
  /** Why the last question got no answer, as the server said it. */
  error?: string;
  /** The error kind from the API client, such as 'budget' for HTTP 429. */
  errorKind?: string;
  /** Why no question can be asked about this issue at all, such as its clause being gone; Ask is held back with it. */
  heldReason?: string;
  /** Opens the card with the cursor in the question box, as the header's Ask button does. */
  startOpen?: boolean;
}

/** Shows the soft-violet Ask AI helper card: toggle header, question box, Ask action, and grounded answer thread. */
export function AskAboutIssue(props: AskAboutIssueProps) {
  const { draft, onDraftChange, onAsk, asking, question, answer, error, errorKind, heldReason, startOpen = false } = props;
  const [open, setOpen] = useState(() => startOpen || Boolean(draft || answer || asking || error));
  const panelId = useId();
  const fieldId = useId();
  const hintId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const openedByHand = useRef(startOpen);
  const answerBlock = useRef<HTMLDivElement>(null);
  const answerSeen = useRef(answer);

  useEffect(() => {
    if (open && openedByHand.current) field.current?.focus();
    openedByHand.current = false;
  }, [open]);

  useEffect(() => {
    if (!answer || answer === answerSeen.current) return;
    answerSeen.current = answer;
    answerBlock.current?.scrollIntoView?.({ block: 'nearest' });
  }, [answer]);

  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <section className="rounded-panel border border-violet-frame/45 bg-violet-tint/45 px-5 py-4 design:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-body font-semibold text-draft-violet hover:underline hover:underline-offset-3"
            onClick={() => {
              openedByHand.current = !open;
              setOpen(!open);
            }}
          >
            <MessageSquareText aria-hidden="true" className="size-4 shrink-0" />
            {issuesWords.ask}
            <Chevron aria-hidden="true" className="size-4 shrink-0" />
          </button>
        </h3>
        {!open && <p className="text-meta text-ink-muted">{issuesUiWords.askHelperNote}</p>}
      </div>
      <div id={panelId} hidden={!open} className="mt-3 border-t border-violet-frame/25 pt-3.5">
        <label htmlFor={fieldId} className="text-meta font-semibold text-ink">
          {issuesWords.question}
        </label>
        <textarea
          ref={field}
          id={fieldId}
          rows={3}
          maxLength={500}
          aria-describedby={hintId}
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          className={FIELD}
        />
        <p id={hintId} className="mt-1.5 text-meta text-ink-muted">
          {issuesWords.askHint}
        </p>
        <ActionWithReason
          className="mt-2.5"
          label={issuesWords.askButton}
          variant="secondary"
          size="sm"
          busy={asking}
          disabledReason={heldReason ?? (draft.trim() ? undefined : issuesWords.writeQuestion)}
          onClick={onAsk}
        />
        <JobProgressLine
          className="mt-2.5"
          status={asking ? 'running' : error ? 'failed' : 'idle'}
          last={error && !asking ? { type: 'failed', message: error, kind: errorKind ?? 'ask' } : undefined}
          runningText={issuesWords.thinking}
          failedText={errorKind === 'budget' ? undefined : issuesWords.askFailed}
        />
        <div aria-live="polite">
          {answer && (
            <div ref={answerBlock} className="mt-4">
              {question && (
                <>
                  <p className="text-meta font-semibold text-ink-muted">{issuesWords.youAsked}</p>
                  <p className="mt-0.5 text-table break-words whitespace-pre-line text-ink">{question}</p>
                </>
              )}
              <RecordChange value={answer.answer} className="mt-2 block">
                <AiSuggestion>
                  <p className="text-body text-ink">{answer.answer}</p>
                  {answer.clauseIds.length > 0 && (
                    <p className="mt-2 text-meta text-ink-muted">{issuesWords.basedOn(answer.clauseIds)}</p>
                  )}
                </AiSuggestion>
              </RecordChange>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
