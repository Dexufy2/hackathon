import { useEffect, useId, useRef } from 'react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { AiNotice } from '@components/AiNotice/AiNotice';
import { AiSuggestion } from '@components/AiSuggestion/AiSuggestion';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { issuesWords } from '@constants/copy';
import type { IssueAnswer } from '@domain/issues';

// "Ask about this issue", opened in place by the Ask AI button in the issue's header, so the officer keeps their place:
// a calm soft-violet box right under the title with the question box, the Ask action and the grounded answer. The
// header button opens and closes it; opened by hand, the cursor goes straight into the question box.

// The API's own limit for one question.
const MAX_QUESTION = 500;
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
  /** Puts the cursor in the question box as the box appears, as the header's Ask AI button does. */
  focusOnOpen?: boolean;
}

/** Shows the Ask box in place: the question box, the Ask action and the grounded answer. */
export function AskAboutIssue(props: AskAboutIssueProps) {
  const { draft, onDraftChange, onAsk, asking, question, answer, error, errorKind, heldReason, focusOnOpen = false } = props;
  const headingId = useId();
  const fieldId = useId();
  const hintId = useId();
  const length = draft.trim().length;
  // Long text is kept and refused with a reason, never cut, so the officer sees why nothing was sent.
  const tooLong = length > MAX_QUESTION;
  const field = useRef<HTMLTextAreaElement>(null);
  const answerBlock = useRef<HTMLDivElement>(null);
  const answerSeen = useRef(answer);

  useEffect(() => {
    if (focusOnOpen) field.current?.focus({ preventScroll: true });
  }, [focusOnOpen]);

  useEffect(() => {
    if (!answer || answer === answerSeen.current) return;
    answerSeen.current = answer;
    answerBlock.current?.scrollIntoView?.({ block: 'nearest' });
  }, [answer]);

  return (
    <section aria-labelledby={headingId} className="rounded-control border border-violet-frame/45 bg-violet-tint/45 px-4 py-3.5 design:px-5">
      <h3 id={headingId} className="text-body font-semibold text-draft-violet">{issuesWords.ask}</h3>
      <label htmlFor={fieldId} className="mt-2.5 block text-meta font-semibold text-ink">
        {issuesWords.question}
      </label>
      <textarea
        ref={field}
        id={fieldId}
        rows={3}
        aria-invalid={tooLong || undefined}
        aria-describedby={hintId}
        value={draft}
        onChange={(event) => onDraftChange(event.target.value)}
        className={FIELD}
      />
      <p id={hintId} className="mt-1.5 text-meta text-ink-muted">
        {issuesWords.askHint}
      </p>
      <AiNotice className="mt-1.5" />
      <ActionWithReason
        className="mt-2.5"
        label={issuesWords.askButton}
        variant="secondary"
        size="sm"
        busy={asking}
        disabledReason={
          heldReason ??
          (length === 0 ? issuesWords.writeQuestion : tooLong ? issuesWords.questionTooLong(length, MAX_QUESTION) : undefined)
        }
        onClick={onAsk}
      />
      <JobProgressLine
        className="mt-2.5"
        status={asking ? 'running' : error ? 'failed' : 'idle'}
        last={error && !asking ? { type: 'failed', message: error, kind: errorKind ?? 'ask' } : undefined}
        runningText={issuesWords.thinking}
        failedText={errorKind === 'budget' || errorKind === 'blocked' ? undefined : issuesWords.askFailed}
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
    </section>
  );
}
