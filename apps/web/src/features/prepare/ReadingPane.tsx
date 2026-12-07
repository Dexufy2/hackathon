import { OctagonAlert } from 'lucide-react';
import type { ClauseId, PolicyVersion, Question } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { QuestionCard, type QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import { ClauseRow } from './ClauseRow';
import { questionsAbout } from './readingFacts';

// The "What I understood" panel: flows naturally down the page with generous reading width. Each clause sits in its
// own clearly separated section with quoted policy text, plain-English rules, and any open questions right below it.

export type ReadingFilter = 'all' | 'questions';

export interface ReadingPaneProps {
  version: PolicyVersion;
  filter: ReadingFilter;
  onFilter: (filter: ReadingFilter) => void;
  focusedClause?: ClauseId;
  onFocusClause: (clauseId: ClauseId) => void;
  /** Hands the screen each clause's row, so a chip can move focus there. */
  registerClause: (clauseId: ClauseId, element: HTMLElement | null) => void;
  /** The question whose answer is being saved. */
  saving?: string;
  /** While Confirm runs: every card ignores presses. */
  confirming?: boolean;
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
            <span className="text-meta tabular-nums text-ink-muted">{prepareWords.clauseCount(model.clauses.length)}</span>
          </div>
          <FilterToggle filter={filter} questions={model.questions.length} onFilter={onFilter} />
        </div>
      }
      bodyLabel={prepareWords.readingBody}
      bodyClassName="p-0"
    >
      {clauses.length === 0 && filter === 'questions' && <EmptyState title={prepareWords.noQuestions} />}
      <ol className="divide-y divide-hairline">
        {clauses.map((clause) => {
          const questions = questionsAbout(model, clause.id);
          return (
            <li key={clause.id} className="px-5 py-5 design:px-6">
              <ClauseRow
                ref={(element) => props.registerClause(clause.id, element)}
                clause={clause}
                reading={model.readings.find((reading) => reading.clauseId === clause.id)}
                rules={model.rules.filter((rule) => rule.clauseId === clause.id)}
                version={version.number}
                answered={asking ? [] : questions.filter((question) => question.answer)}
                focused={props.focusedClause === clause.id}
                onFocus={() => props.onFocusClause(clause.id)}
              />
              {asking && questions.length > 0 && <ClauseQuestions {...props} clauseId={clause.id} questions={questions} />}
            </li>
          );
        })}
      </ol>
    </Pane>
  );
}

type ClauseQuestionsProps = ReadingPaneProps & { clauseId: ClauseId; questions: Question[] };

/** Shows one clause's QuestionCards directly beneath its reading, at comfortable prose width. */
function ClauseQuestions({ clauseId, questions, saving, confirming = false, answerError, onAnswer, onDraftChange, onFocusClause }: ClauseQuestionsProps) {
  return (
    <div onFocus={() => onFocusClause(clauseId)} className="mt-4 grid max-w-policy gap-3">
      {questions.map((question) => (
        <div key={question.id}>
          <QuestionCard
            question={question}
            busy={confirming || saving === question.id}
            onAnswer={(answer) => onAnswer(question.id, answer)}
            onDraftChange={(text) => onDraftChange(question.id, text)}
            className="rounded-control border border-hairline bg-subtle p-4"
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
