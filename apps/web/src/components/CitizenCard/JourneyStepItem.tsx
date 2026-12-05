import type { JourneyStep, Outcome } from '@civic/core';
import { Circle, CircleCheck, CircleQuestionMark, type LucideIcon } from 'lucide-react';
import { outcomeWords, words } from '@constants/copy';
import { outcomeTones, statusClassNames, type StatusTone } from '@constants/theme';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';

// One stop on a citizen's route line: the step, its clause and its result. The step where the journey ended
// is framed in its outcome's tone, marked aria-current="step", and quotes its clause when the text is known.

/** A clause's exact words and the page they sit on, for the quote under the step where a journey ended. */
export interface ClauseSource {
  text: string;
  page: number;
}

interface JourneyStepItemProps {
  step: JourneyStep;
  /** The journey's outcome when this is the step where it ended; undefined for every other step. */
  endedWith?: Outcome;
  quote?: ClauseSource;
}

interface StopLook {
  Icon: LucideIcon;
  tone?: StatusTone;
  word?: string;
}

// Written out so Tailwind finds them: the frame around the step where a journey ended.
const FRAME_CLASS: Record<StatusTone, string> = {
  can: 'border-can',
  blocked: 'border-blocked',
  unknown: 'border-unknown',
  notCovered: 'border-not-covered',
  sideEffect: 'border-side-effect',
};

/** Shows one journey step on the route line; the ending step gets the frame, the outcome word and the clause quote. */
export function JourneyStepItem({ step, endedWith, quote }: JourneyStepItemProps) {
  const look = endedWith ? endLook(endedWith) : stepLook(step);
  const ink = look.tone ? statusClassNames[look.tone].ink : 'text-ink-muted';
  const frame = endedWith && look.tone
    ? ['-ml-1.5 rounded-control border px-2 pt-1.5 pb-2', FRAME_CLASS[look.tone], statusClassNames[look.tone].tint].join(' ')
    : '';
  return (
    <li
      aria-current={endedWith ? 'step' : undefined}
      className="relative pb-3 pl-8.5 text-table before:absolute before:top-6 before:bottom-0 before:left-[11px] before:w-0.5 before:bg-can last:pb-0 last:before:hidden"
    >
      <look.Icon aria-hidden="true" className={['absolute top-0 left-0 size-6', ink].join(' ')} />
      <div className={frame}>
        <p>
          <span className="font-semibold">{step.label}</span>
          {step.clauseId && <span className="text-meta text-ink-muted">{` · ${words.clause} ${step.clauseId}`}</span>}
        </p>
        <p className="text-meta">
          {look.word && <span className={['font-semibold', ink].join(' ')}>{`${look.word}: `}</span>}
          <span className="text-ink-muted">{step.detail}</span>
        </p>
        {endedWith && quote && step.clauseId && (
          <ClauseQuote compact clauseId={step.clauseId} text={quote.text} page={quote.page} className="mt-2" />
        )}
      </div>
    </li>
  );
}

/** Picks the sign, tone and word for the step where a journey ended, from the journey's outcome. */
function endLook(outcome: Outcome): StopLook {
  return { Icon: outcomeIcons[outcome], tone: outcomeTones[outcome], word: outcomeWords[outcome] };
}

/** Picks the sign, tone and word for a step the journey went on past. */
function stepLook(step: JourneyStep): StopLook {
  if (step.result === 'pass') return { Icon: CircleCheck, tone: 'can', word: words.passed };
  if (step.result === 'unknown') return { Icon: CircleQuestionMark, tone: 'unknown', word: outcomeWords.unknown };
  if (step.result === 'fail') return { Icon: Circle, word: words.doesNotApply };
  return { Icon: Circle };
}
