import type { ComponentType, SVGProps } from 'react';
import { CirclePlus, SquareCheck } from 'lucide-react';
import type { RetestResult } from '@civic/core';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { BlockedSign } from '@components/OutcomeTag/OutcomeSigns';
import { retestWords } from '@constants/copy';

// The four counts of a retest in one strip: Fixed, Still blocked, Side effects of your change and New issues. Each is a
// sign, the number in the number face, and its word. At 1440 they sit on one line; at 1280 they wrap to two by two.

interface Count { Icon: ComponentType<SVGProps<SVGSVGElement>>; ink: string; value: number; word: string }

/** Lists the four counts this retest found, in the strip's order. */
function countsOf(result: RetestResult): Count[] {
  return [
    { Icon: SquareCheck, ink: 'text-can', value: result.counts.fixed, word: retestWords.fixed },
    { Icon: BlockedSign, ink: 'text-blocked', value: result.counts.still_broken, word: retestWords.stillBlocked },
    { Icon: WarningDiamond, ink: 'text-side-effect', value: result.counts.side_effect, word: retestWords.sideEffects },
    { Icon: CirclePlus, ink: 'text-ink-muted', value: result.newIssueKeys.length, word: retestWords.newIssues },
  ];
}

/** Shows the retest's four counts as sign, number and word. */
export function RetestCounts({ result, className }: { result: RetestResult; className?: string }) {
  return (
    <ul
      aria-label={retestWords.countsLabel}
      className={['grid grid-cols-2 gap-x-5 gap-y-1.5 border-b border-hairline pb-2.5 design:flex design:flex-wrap', className]
        .filter(Boolean)
        .join(' ')}
    >
      {countsOf(result).map(({ Icon, ink, value, word }) => (
        <li key={word} className={`inline-flex items-center gap-1.5 text-table whitespace-nowrap ${ink}`}>
          <Icon aria-hidden="true" className="size-4 shrink-0" />
          <span className="font-num text-[17px] leading-5 font-semibold tabular-nums">{value}</span>
          <span className="text-ink">{word}</span>
        </li>
      ))}
    </ul>
  );
}
