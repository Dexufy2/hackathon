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
  /** The claim rests on an appeal: drawn as not yet settled, never as a sure claim. */
  appeal?: boolean;
  className?: string;
}

/** An appeal is a route, not a result: amber and dashed, like any check the test could not settle. */
const APPEAL_LOOK = { tone: 'unknown', Icon: UnknownSign, dashed: true } as const satisfies { tone: StatusTone; Icon: Sign; dashed: boolean };

/** Shows a citizen's outcome under one version as its sign and its word, or "Allowed via appeal". */
export function OutcomeBadge({ outcome, t, appeal = false, className }: OutcomeBadgeProps) {
  const { tone, Icon, dashed } = appeal && outcome === 'eligible' ? APPEAL_LOOK : outcomeLook[outcome];
  const look = statusClassNames[tone];
  return (
    <span data-outcome={outcome} data-appeal={appeal || undefined} className={cn(TAG, look.ink, look.tint, dashed ? 'border-dashed' : 'border-solid', className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {t(appeal && outcome === 'eligible' ? 'result.appeal' : `outcome.${outcome}`)}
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
  appeal?: boolean;
  className?: string;
}

/** Shows how one stop went, such as the stop octagon and "Blocked", or "Allowed on appeal". */
export function ResultBadge({ result, t, appeal = false, className }: ResultBadgeProps) {
  const { tone, Icon, dashed } = appeal ? APPEAL_LOOK : resultLook[result];
  const look = statusClassNames[tone];
  return (
    <span data-result={result} data-appeal={appeal || undefined} className={cn(TAG, look.ink, look.tint, dashed ? 'border-dashed' : 'border-solid', className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {t(appeal ? 'result.appeal' : `result.${result}`)}
    </span>
  );
}

/** The sign alone for a stop's result, for the journey line; the word sits beside it. */
export function ResultSign({ result, appeal = false, className }: { result: JourneyStepResult; appeal?: boolean; className?: string }) {
  const { tone, Icon } = appeal ? APPEAL_LOOK : resultLook[result];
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

const AVATAR_TONES = [
  'bg-signboard text-white',
  'bg-can-tint text-can border border-can/30',
  'bg-unknown-tint text-unknown border border-unknown/30',
  'bg-selected text-signboard border border-signboard/25',
  'bg-subtle text-ink border border-control',
] as const;

/** Deterministic initials badge for a citizen, so picker, stop cards and neighbour panels share one identity mark. */
export function CitizenAvatar({
  id,
  name,
  size = 'md',
  className,
}: {
  id: string;
  name: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = parts.length >= 2
    ? `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase()
    : (parts[0]?.slice(0, 2) ?? 'CZ').toUpperCase();
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  const tone = AVATAR_TONES[hash % AVATAR_TONES.length];

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full font-semibold select-none',
        size === 'sm' ? 'size-7 text-caption' : 'size-9 text-meta',
        tone,
        className,
      )}
    >
      {initials}
    </span>
  );
}
