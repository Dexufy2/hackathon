import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { AiSuggestion } from '@components/AiSuggestion/AiSuggestion';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { issuesWords } from '@constants/copy';
import type { IssueAnswer } from '@domain/issues';

// "Ask about this issue", collapsed at the end of the issue's evidence. Opened, it is a question box and Ask; the
// answer shows below, under the question it answers, inside the Suggested by AI frame with the clauses it relied on.
// A new answer is brought into view inside the panel and read out politely. Ask is held back while the box is empty,
// while a question is with the AI, and for good when the issue's clause is gone, since the AI answers from it. A
// failure is put in the layout's sentence, except a used-up AI budget, whose own message already says what to do and
// shows as it is.

// The API's fixed opening for a used-up AI budget (apps/api/src/services/bedrockService.ts). The web client passes no
// HTTP status, so the 429 is known by its words.
const BUDGET_REFUSAL = 'The AI budget for this app is used up';
const FIELD = 'mt-1 block min-h-20 w-full resize-y rounded-control border border-control bg-panel px-3 py-2 text-body text-ink';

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
  /** Why no question can be asked about this issue at all, such as its clause being gone; Ask is held back with it. */
  heldReason?: string;
}

/** Shows the collapsed Ask section: the question box, Ask, the thinking or failure line, and the answer to the question. */
export function AskAboutIssue(props: AskAboutIssueProps) {
  const { draft, onDraftChange, onAsk, asking, question, answer, error, heldReason } = props;
  const [open, setOpen] = useState(() => Boolean(draft || answer || asking || error));
  const panelId = useId();
  const fieldId = useId();
  const hintId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const openedByHand = useRef(false);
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
    <section>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-table font-semibold text-signboard hover:underline hover:underline-offset-3"
          onClick={() => {
            openedByHand.current = !open;
            setOpen(!open);
          }}
        >
          <Chevron aria-hidden="true" className="size-4 shrink-0" />
          {issuesWords.ask}
        </button>
      </h3>
      <div id={panelId} hidden={!open} className="mt-1">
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
        <p id={hintId} className="mt-1 text-meta text-ink-muted">
          {issuesWords.askHint}
        </p>
        <ActionWithReason
          className="mt-2"
          label={issuesWords.askButton}
          variant="secondary"
          size="sm"
          busy={asking}
          disabledReason={heldReason ?? (draft.trim() ? undefined : issuesWords.writeQuestion)}
          onClick={onAsk}
        />
        <JobProgressLine
          className="mt-2"
          status={asking ? 'running' : error ? 'failed' : 'idle'}
          last={error && !asking ? { type: 'failed', message: error, kind: 'ask' } : undefined}
          runningText={issuesWords.thinking}
          failedText={failureLine}
        />
        <div aria-live="polite">
          {answer && (
            <div ref={answerBlock} className="mt-3">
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

/** Words a failed question: a used-up budget as the server said it, anything else in the layout's sentence. */
function failureLine(message: string): string {
  return message.startsWith(BUDGET_REFUSAL) ? message : issuesWords.askFailed(message);
}
