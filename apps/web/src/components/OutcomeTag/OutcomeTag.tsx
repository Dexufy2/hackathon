import type { Outcome } from '@civic/core';
import { outcomeWords } from '@constants/copy';
import { outcomeTones, statusClassNames } from '@constants/theme';
import { outcomeIcons } from './outcomeIcons';

// A status tag for one journey outcome: its sign shape and its word, with the tone colour only as a third signal.

const TAG_CLASS =
  'inline-flex h-6 items-center gap-1.5 rounded-tag border border-current/40 px-2 text-meta font-semibold whitespace-nowrap';

interface OutcomeTagProps {
  outcome: Outcome;
  className?: string;
}

/** Shows an outcome as its icon plus its word, such as a stop octagon and "Blocked"; Unknown also gets a dashed edge. */
export function OutcomeTag({ outcome, className }: OutcomeTagProps) {
  const tone = statusClassNames[outcomeTones[outcome]];
  const Icon = outcomeIcons[outcome];
  const edge = outcome === 'unknown' ? 'border-dashed' : 'border-solid';
  return (
    <span className={[TAG_CLASS, tone.ink, tone.tint, edge, className].filter(Boolean).join(' ')}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {outcomeWords[outcome]}
    </span>
  );
}
