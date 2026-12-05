import type { ComponentType, SVGProps } from 'react';
import { ArrowRightLeft, CheckCheck, Flag, Minus, SquareCheck } from 'lucide-react';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { BlockedSign, CanClaimSign } from '@components/OutcomeTag/OutcomeSigns';
import { transitionWords, words } from '@constants/copy';
import type { RowKind } from './transitionRows';

// What a retest did to one citizen, as a sign plus a word in the tone of what happened: a warning diamond for a side
// effect of the change, a square tick for Fixed, a double tick for Still fixed, a stop octagon for Still blocked. The
// sign and the word carry the meaning; the colour only repeats it.

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const LOOKS: Record<RowKind, { Icon: Icon; ink: string; word: string }> = {
  side_effect: { Icon: WarningDiamond, ink: 'text-side-effect', word: transitionWords.side_effect },
  intended_change: { Icon: Flag, ink: 'text-ink-muted', word: transitionWords.intended_change },
  fixed: { Icon: SquareCheck, ink: 'text-can', word: transitionWords.fixed },
  still_broken: { Icon: BlockedSign, ink: 'text-blocked', word: transitionWords.still_broken },
  other_change: { Icon: ArrowRightLeft, ink: 'text-unknown', word: words.otherChange },
  still_fixed: { Icon: CheckCheck, ink: 'text-can', word: words.stillFixed },
  still_works: { Icon: CanClaimSign, ink: 'text-can', word: transitionWords.still_works },
  no_change: { Icon: Minus, ink: 'text-ink-muted', word: words.noChange },
};

/** Shows what a retest did to one citizen as a sign and a word, such as a warning diamond and "Side effect of your change". */
export function TransitionKindTag({ kind }: { kind: RowKind }) {
  const { Icon, ink, word } = LOOKS[kind];
  return (
    <span className={`inline-flex items-start gap-1.5 text-table font-semibold ${ink}`}>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{word}</span>
    </span>
  );
}
