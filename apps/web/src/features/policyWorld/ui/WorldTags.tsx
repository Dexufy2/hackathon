import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { BlockedSign, CanClaimSign, NotCoveredSign, PlainStopSign, UnknownSign, type Sign } from '@components/OutcomeTag/OutcomeSigns';
import { statusClassNames, type StatusTone } from '@constants/theme';
import { cn } from '@utils/cn';
import type { Change, Outcome } from '../types';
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
