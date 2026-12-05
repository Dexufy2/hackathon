import type { Ref } from 'react';
import type { Clause, ClauseReading, PolicyRule, Question } from '@civic/core';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { questionWords, words } from '@constants/copy';
import { cn } from '@utils/cn';
import { RuleSourceTag } from './RuleSourceTag';
import { ruleLine } from './ruleLines';

// One clause as the reader understood it: the clause quoted on its paper (376 px at 1280, 400 px at the design width),
// then the plain summary and one plain line per rule, each tagged with where it came from. The same columns line up
// the QuestionCards, so a clause that needs an answer sits in the same grid. The row can take focus (a chip moves the
// officer here), and the focused clause is tinted so it is easy to find again.

/** The quote and understanding columns, shared with the QuestionCards in the same list. Complete literal classes. */
export const CLAUSE_COLUMNS = 'grid-cols-[376px_minmax(0,1fr)] design:grid-cols-[400px_minmax(0,1fr)]';

interface ClauseRowProps {
  clause: Clause;
  reading?: ClauseReading;
  rules: PolicyRule[];
  /** The version the clause is quoted from, for its tab. */
  version: number;
  /** Questions about this clause that were answered, shown as the officer's answers. */
  answered?: Question[];
  focused?: boolean;
  onFocus?: () => void;
  ref?: Ref<HTMLElement>;
}

/** Shows one clause quoted beside its plain summary and rule lines. */
export function ClauseRow({ clause, reading, rules, version, answered = [], focused = false, onFocus, ref }: ClauseRowProps) {
  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-label={`${words.clause} ${clause.id}`}
      data-focused={focused}
      onFocus={onFocus}
      className={cn('-mx-2 grid gap-x-5 gap-y-3 rounded-control px-2 pb-3 data-[focused=true]:bg-selected-soft', CLAUSE_COLUMNS)}
    >
      <ClauseQuote compact clauseId={clause.id} text={clause.text} page={clause.page} version={version} />
      <div className="min-w-0 pt-3">
        {reading && <p className="text-body text-ink">{reading.plainSummary}</p>}
        {rules.length > 0 && (
          <ul className="mt-2 grid gap-2">
            {rules.map((rule) => (
              <li key={rule.id} className="text-table text-ink">
                <span className="mr-2">{ruleLine(rule)}</span>
                <RuleSourceTag source={rule.source} />
              </li>
            ))}
          </ul>
        )}
        {answered.map((question) => (
          <p key={question.id} className="mt-2 text-meta text-ink-muted">
            {`${questionWords.yourAnswer}: ${answerText(question)}`}
          </p>
        ))}
      </div>
    </article>
  );
}

/** Writes a saved answer in words: the officer's own words for a clarify answer, otherwise the choice's label. */
function answerText(question: Question): string {
  const answer = question.answer;
  if (answer?.kind === 'clarify') return answer.text ?? questionWords.clarify;
  return answer?.kind === 'confirm' ? questionWords.confirm : questionWords.notSure;
}
