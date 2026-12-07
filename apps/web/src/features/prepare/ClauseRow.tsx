import type { Ref } from 'react';
import type { Clause, ClauseReading, PolicyRule, Question } from '@civic/core';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { questionWords, words } from '@constants/copy';
import { RuleSourceTag } from './RuleSourceTag';
import { ruleLine } from './ruleLines';

// One clause as the reader understood it: the clause quoted on warm policy paper at comfortable reading width,
// followed directly by its plain-English summary, extracted rule lines, and saved officer answers once confirmed.
// Focusing a row tints it gently so jumping from a top chip lands on an unmistakable target.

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

/** Shows one clause quoted above its plain-English summary and extracted rules. */
export function ClauseRow({ clause, reading, rules, version, answered = [], focused = false, onFocus, ref }: ClauseRowProps) {
  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-label={`${words.clause} ${clause.id}`}
      data-focused={focused}
      onFocus={onFocus}
      className="-mx-3 max-w-policy rounded-control px-3 py-2.5 transition-colors data-[focused=true]:bg-selected-soft"
    >
      <ClauseQuote compact clauseId={clause.id} text={clause.text} page={clause.page} version={version} />
      <div className="mt-3.5 grid gap-2.5">
        {reading && <p className="text-body leading-relaxed text-ink">{reading.plainSummary}</p>}
        {rules.length > 0 && (
          <ul className="grid gap-2">
            {rules.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-table text-ink">
                <span>{ruleLine(rule)}</span>
                <RuleSourceTag source={rule.source} />
              </li>
            ))}
          </ul>
        )}
        {answered.map((question) => (
          <p key={question.id} className="text-meta text-ink-muted">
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
