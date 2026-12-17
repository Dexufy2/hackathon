import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { BlockedSign, CanClaimSign, NotCoveredSign, PlainStopSign, UnknownSign, type Sign } from '@components/OutcomeTag/OutcomeSigns';
import { statusClassNames, type StatusTone } from '@constants/theme';
import { cn } from '@utils/cn';
import type { Change, JourneyStepResult, Outcome } from '../types';
import type { HudTranslate } from './storyAdapter';

// Status tags in the game's words, drawn exactly like Civic Zero's OutcomeTag: the sign shape first, then the word,
// with the tone colour only as the third signal. "Newly blocked" keeps the side-effect warning diamond, in Blocked red
// so it matches the red marker over that citizen in the town.

const TAG = 'inline-flex h-6 items-center gap-1.5 rounded-tag border border-current/40 px-2 text-meta font-semibold whitespace-nowrap';

const outcomeLook: Record<Outcome, { tone: StatusTone; Icon: Sign; dashed?: boolean }> = {
  eligible: { tone: 'can', Icon: CanClaimSign },
  blocked: { tone: 'blocked', Icon: BlockedSign },
  unclear: { tone: 'unknown', Icon: UnknownSign, dashed: true },
  not_covered: { tone: 'notCovered', Icon: NotCoveredSign },
};

const changeLook: Record<Change, { tone: StatusTone; Icon: Sign }> = {
  newly_helped: { tone: 'can', Icon: CanClaimSign },
  newly_blocked: { tone: 'blocked', Icon: WarningDiamond },
  same_helped: { tone: 'notCovered', Icon: PlainStopSign },
  same_blocked: { tone: 'notCovered', Icon: PlainStopSign },
  changed_other: { tone: 'unknown', Icon: PlainStopSign },
};

interface OutcomeBadgeProps {
  outcome: Outcome;
  t: HudTranslate;
  className?: string;
}

/** Shows a citizen's outcome under one version as its sign and its word. */
export function OutcomeBadge({ outcome, t, className }: OutcomeBadgeProps) {
  const { tone, Icon, dashed } = outcomeLook[outcome];
  const look = statusClassNames[tone];
  return (
    <span data-outcome={outcome} className={cn(TAG, look.ink, look.tint, dashed ? 'border-dashed' : 'border-solid', className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {t(`outcome.${outcome}`)}
    </span>
  );
}

interface ChangeBadgeProps {
  change: Change;
  t: HudTranslate;
  className?: string;
}

/** Shows what the amendment did for a citizen, such as the warning diamond and "Newly blocked". */
export function ChangeBadge({ change, t, className }: ChangeBadgeProps) {
  const { tone, Icon } = changeLook[change];
  const look = statusClassNames[tone];
  return (
    <span data-change={change} className={cn(TAG, look.ink, look.tint, 'border-solid', className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {t(`change.${change}`)}
    </span>
  );
}

const resultLook: Record<JourneyStepResult, { tone: StatusTone; Icon: Sign; dashed?: boolean }> = {
  pass: { tone: 'can', Icon: CanClaimSign },
  blocked: { tone: 'blocked', Icon: BlockedSign },
  unclear: { tone: 'unknown', Icon: UnknownSign, dashed: true },
  info: { tone: 'notCovered', Icon: PlainStopSign },
};

interface ResultBadgeProps {
  result: JourneyStepResult;
  t: HudTranslate;
  className?: string;
}

/** Shows how one stop went, such as the stop octagon and "Blocked". */
export function ResultBadge({ result, t, className }: ResultBadgeProps) {
  const { tone, Icon, dashed } = resultLook[result];
  const look = statusClassNames[tone];
  return (
    <span data-result={result} className={cn(TAG, look.ink, look.tint, dashed ? 'border-dashed' : 'border-solid', className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {t(`result.${result}`)}
    </span>
  );
}

/** The sign alone for a stop's result, for the journey line; the word sits beside it. */
export function ResultSign({ result, className }: { result: JourneyStepResult; className?: string }) {
  const { tone, Icon } = resultLook[result];
  return <Icon aria-hidden="true" className={cn('size-5 shrink-0', statusClassNames[tone].ink, className)} />;
}

/** The clause a result rests on, as the clause tab Civic Zero puts on quoted policy text. */
export function ClauseTab({ clauseRef, t, className }: { clauseRef: string; t: HudTranslate; className?: string }) {
  return (
    <span className={cn('inline-flex h-5.5 items-center rounded-tag border border-quote-frame bg-clause-tab px-2 text-caption font-semibold whitespace-nowrap text-ink', className)}>
      {t('dialogue.clause', { ref: clauseRef })}
    </span>
  );
}

/** A keyboard key, drawn as a small cap. The words beside it say what it does. */
export function KeyCap({ children, className }: { children: string; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex h-6 min-w-6 items-center justify-center rounded-tag border border-control border-b-2 bg-panel px-1.5 font-ui text-caption font-semibold text-ink',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
