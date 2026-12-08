import { readableJourneyStep, type JourneyStep, type Outcome } from '@civic/core';
import { outcomeWords, words } from '@constants/copy';
import { outcomeTones, statusClassNames, type StatusTone } from '@constants/theme';
import { ClauseQuote } from '@components/ClauseQuote/ClauseQuote';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';
import { PlainStopSign, type Sign } from '@components/OutcomeTag/OutcomeSigns';

// One stop on a citizen's route line: the step, its clause and its result. The step where the journey ended
// is framed in its outcome's tone, marked aria-current="step", and quotes its clause when the text is known.
// The line down to the next stop takes the colour of the stop it leaves, and is dashed unless that stop passed,
// so the line never implies a pass that didn't happen, with or without colour. Words an older run saved in a form
// that reads badly, such as "How to verification", are shown as plain sentences (readableJourneyStep).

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
  Sign: Sign;
  tone?: StatusTone;
  word?: string;
  passed: boolean;
}

const ITEM_CLASS =
  'relative pb-3 pl-8.5 text-table before:absolute before:top-6 before:bottom-0 before:left-[11px] before:w-0 before:border-l-2 last:pb-0 last:before:hidden';

// Written out so Tailwind finds them: the frame around the step where a journey ended.
const FRAME_CLASS: Record<StatusTone, string> = {
  can: 'border-can',
  blocked: 'border-blocked',
  unknown: 'border-unknown',
  notCovered: 'border-not-covered',
  sideEffect: 'border-side-effect',
};

// Written out so Tailwind finds them: the line down to the next stop, in the colour of the stop it leaves.
const LINE_CLASS: Record<StatusTone, string> = {
  can: 'before:border-can',
  blocked: 'before:border-blocked',
  unknown: 'before:border-unknown',
  notCovered: 'before:border-not-covered',
  sideEffect: 'before:border-side-effect',
};
const NEUTRAL_LINE_CLASS = 'before:border-control';

/** Shows one journey step on the route line; the ending step gets the frame, the outcome word and the clause quote. */
export function JourneyStepItem({ step: saved, endedWith, quote }: JourneyStepItemProps) {
  const step = readableJourneyStep(saved);
  const look = endedWith ? endLook(endedWith) : stepLook(step);
  const ink = look.tone ? statusClassNames[look.tone].ink : 'text-ink-muted';
  const signInk = look.tone ? ink : 'text-control';
  const line = [look.tone ? LINE_CLASS[look.tone] : NEUTRAL_LINE_CLASS, look.passed ? '' : 'before:border-dashed'];
  const frame = endedWith && look.tone
    ? ['-ml-1.5 rounded-control border px-2 pt-1.5 pb-2', FRAME_CLASS[look.tone], statusClassNames[look.tone].tint].join(' ')
    : '';
  return (
    <li aria-current={endedWith ? 'step' : undefined} className={[ITEM_CLASS, ...line].filter(Boolean).join(' ')}>
      <look.Sign className={['absolute top-0 left-0 size-6', signInk].join(' ')} />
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
  return { Sign: outcomeIcons[outcome], tone: outcomeTones[outcome], word: outcomeWords[outcome], passed: false };
}

/** Picks the sign, tone and word for a step the journey went on past; only a passed step leaves a solid line. */
function stepLook(step: JourneyStep): StopLook {
  if (step.result === 'pass') return { Sign: outcomeIcons.route_open, tone: 'can', word: words.passed, passed: true };
  if (step.result === 'unknown') return { Sign: outcomeIcons.unknown, tone: 'unknown', word: outcomeWords.unknown, passed: false };
  if (step.result === 'fail') return { Sign: PlainStopSign, word: words.doesNotApply, passed: false };
  return { Sign: PlainStopSign, passed: false };
}
