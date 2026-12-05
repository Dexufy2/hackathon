import { OctagonAlert } from 'lucide-react';
import type { ClauseId, PolicyVersion, Question } from '@civic/core';
import { Pane } from '@components/Pane/Pane';
import { QuestionCard, type QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import { CLAUSE_COLUMNS, ClauseRow } from './ClauseRow';
import { questionsAbout } from './readingFacts';

// The "What I understood" panel: one ClauseRow per clause, and a QuestionCard in the same grid for each question the
// officer can still answer. The header shows the clause count and the All | Questions filter. Once the reading is
// confirmed every clause is a ClauseRow with its answers shown, since answers can no longer change.

export type ReadingFilter = 'all' | 'questions';

export interface ReadingPaneProps {
  version: PolicyVersion;
  filter: ReadingFilter;
  onFilter: (filter: ReadingFilter) => void;
  focusedClause?: ClauseId;
  onFocusClause: (clauseId: ClauseId) => void;
  /** Hands the screen each clause's focus target (its row, or its first question), so a chip can move focus there. */
  registerClause: (clauseId: ClauseId, element: HTMLElement | null) => void;
  /** The question whose answer is being saved. */
  saving?: string;
  answerError?: { questionId: string; message: string };
  onAnswer: (questionId: string, answer: QuestionAnswer) => void;
  onDraftChange: (questionId: string, text: string) => void;
}

/** Shows what the reader understood of each clause, with its questions, under the All | Questions filter. */
export function ReadingPane(props: ReadingPaneProps) {
  const { version, filter, onFilter } = props;
  const { model } = version;
  const asking = !version.confirmedAt;
  const clauses = filter === 'all' ? model.clauses : model.clauses.filter((clause) => questionsAbout(model, clause.id).length > 0);
  return (
    <Pane
      aria-labelledby="prepare-understood"
      header={
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-baseline gap-3">
            <h2 id="prepare-understood" className="text-title text-ink">{prepareWords.understood}</h2>
            <span className="text-meta text-ink-muted">{prepareWords.clauseCount(model.clauses.length)}</span>
          </div>
          <FilterToggle filter={filter} questions={model.questions.length} onFilter={onFilter} />
        </div>
      }
      bodyClassName="px-4 py-2"
    >
      <ol className="grid gap-4">
        {clauses.map((clause) => {
          const questions = questionsAbout(model, clause.id);
          return (
            <li key={clause.id}>
              {asking && questions.length > 0 ? (
                <ClauseQuestions {...props} clause={clause} questions={questions} />
              ) : (
                <ClauseRow
                  ref={(element) => props.registerClause(clause.id, element)}
                  clause={clause}
                  reading={model.readings.find((reading) => reading.clauseId === clause.id)}
                  rules={model.rules.filter((rule) => rule.clauseId === clause.id)}
                  version={version.number}
                  answered={questions.filter((question) => question.answer)}
                  focused={props.focusedClause === clause.id}
                  onFocus={() => props.onFocusClause(clause.id)}
                />
              )}
            </li>
          );
        })}
      </ol>
    </Pane>
  );
}

type ClauseQuestionsProps = ReadingPaneProps & { clause: PolicyVersion['model']['clauses'][number]; questions: Question[] };

/** Shows the QuestionCards for one clause on the ClauseRow grid; the first card is the clause's focus target. */
function ClauseQuestions({ clause, questions, saving, answerError, onAnswer, onDraftChange, registerClause, focusedClause, onFocusClause }: ClauseQuestionsProps) {
  return (
    <div
      data-focused={focusedClause === clause.id}
      onFocus={() => onFocusClause(clause.id)}
      className="-mx-2 grid gap-4 rounded-control px-2 pb-3 data-[focused=true]:bg-selected-soft"
    >
      {questions.map((question, index) => (
        <div key={question.id}>
          <QuestionCard
            ref={index === 0 ? (element) => registerClause(clause.id, element) : undefined}
            question={question}
            clause={{ text: clause.text, page: clause.page }}
            columns={CLAUSE_COLUMNS}
            busy={saving === question.id}
            onAnswer={(answer) => onAnswer(question.id, answer)}
            onDraftChange={(text) => onDraftChange(question.id, text)}
          />
          {answerError?.questionId === question.id && (
            <p role="alert" className="mt-2 flex items-start gap-2 text-table font-semibold text-blocked">
              <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {answerError.message}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

interface FilterToggleProps {
  filter: ReadingFilter;
  questions: number;
  onFilter: (filter: ReadingFilter) => void;
}

/** Draws the All | Questions (n) switch as two pressed-state buttons. */
function FilterToggle({ filter, questions, onFilter }: FilterToggleProps) {
  const options: { value: ReadingFilter; label: string }[] = [
    { value: 'all', label: prepareWords.all },
    { value: 'questions', label: prepareWords.questions(questions) },
  ];
  return (
    <div role="group" aria-label={prepareWords.show} className="inline-flex rounded-control border border-control p-0.5">
      {options.map((option) => (
        <Button
          key={option.value}
          variant="ghost"
          size="sm"
          aria-pressed={filter === option.value}
          onClick={() => onFilter(option.value)}
          className="h-7 rounded-tag px-3 text-table aria-pressed:bg-signboard aria-pressed:text-white aria-pressed:hover:bg-signboard"
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}
