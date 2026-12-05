import { OctagonAlert } from 'lucide-react';
import type { ClauseId, PolicyVersion, Question } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { Pane } from '@components/Pane/Pane';
import { QuestionCard, type QuestionAnswer } from '@components/QuestionCard/QuestionCard';
import { Button } from '@components/ui/button';
import { prepareWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { CLAUSE_COLUMNS, ClauseRow } from './ClauseRow';
import { questionsAbout } from './readingFacts';

// The "What I understood" panel: one ClauseRow per clause, showing what the reader understood, and under a clause with
// questions its QuestionCards, in the understanding column of the same grid, so the officer reads the uncertain clause
// before answering. The header shows the clause count and the All | Questions filter. Once the reading is confirmed
// the cards go and each ClauseRow shows its answers, since answers can no longer change.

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
            <span className="text-meta text-ink-muted">{prepareWords.clauseCount(model.clauses.length)}</span>
          </div>
          <FilterToggle filter={filter} questions={model.questions.length} onFilter={onFilter} />
        </div>
      }
      bodyLabel={prepareWords.readingBody}
      bodyClassName="px-4 py-2"
    >
      {clauses.length === 0 && filter === 'questions' && <EmptyState title={prepareWords.noQuestions} />}
      <ol className="grid gap-4">
        {clauses.map((clause) => {
          const questions = questionsAbout(model, clause.id);
          return (
            <li key={clause.id}>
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

/** Shows one clause's QuestionCards under its row, in the understanding column, so the grid stays lined up. */
function ClauseQuestions({ clauseId, questions, saving, confirming = false, answerError, onAnswer, onDraftChange, onFocusClause }: ClauseQuestionsProps) {
  return (
    <div onFocus={() => onFocusClause(clauseId)} className={cn('-mx-2 grid gap-x-5 px-2 pb-3', CLAUSE_COLUMNS)}>
      <div className="col-start-2 grid min-w-0 gap-4">
        {questions.map((question) => (
          <div key={question.id}>
            <QuestionCard
              question={question}
              busy={confirming || saving === question.id}
              onAnswer={(answer) => onAnswer(question.id, answer)}
              onDraftChange={(text) => onDraftChange(question.id, text)}
              className="rounded-control border border-hairline bg-panel p-3"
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
