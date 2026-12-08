import type { ComponentType, SVGProps } from 'react';
import { CirclePlus, SquareCheck } from 'lucide-react';
import type { RetestResult } from '@civic/core';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { BlockedSign } from '@components/OutcomeTag/OutcomeSigns';
import { retestWords } from '@constants/copy';

// The four counts of a retest in a spacious four-card KPI strip: Fixed, Still blocked, Side effects of your change,
// and New issues. Each card displays a sign, tabular numeral, and clear label, flowing 2x2 on narrow widths and 4-up
// on standard screens.

interface Count { Icon: ComponentType<SVGProps<SVGSVGElement>>; ink: string; surface: string; value: number; word: string }

/** Lists the four counts this retest found, in the strip's order. */
function countsOf(result: RetestResult): Count[] {
  return [
    { Icon: SquareCheck, ink: 'text-can', surface: 'border-can/25 bg-can-tint/45', value: result.counts.fixed, word: retestWords.fixed },
    { Icon: BlockedSign, ink: 'text-blocked', surface: 'border-blocked/25 bg-blocked-tint/45', value: result.counts.still_broken, word: retestWords.stillBlocked },
    { Icon: WarningDiamond, ink: 'text-side-effect', surface: 'border-side-effect/25 bg-side-effect-tint/55', value: result.counts.side_effect, word: retestWords.sideEffects },
    { Icon: CirclePlus, ink: 'text-ink-muted', surface: 'border-hairline bg-subtle', value: result.newIssueKeys.length, word: retestWords.newIssues },
  ];
}

/** Shows the retest's four counts as spacious KPI cards with sign, number and word. */
export function RetestCounts({ result, className }: { result: RetestResult; className?: string }) {
  return (
    <ul
      aria-label={retestWords.countsLabel}
      className={['grid grid-cols-2 gap-3 sm:grid-cols-4', className].filter(Boolean).join(' ')}
    >
      {countsOf(result).map(({ Icon, ink, surface, value, word }) => (
        <li
          key={word}
          className={`flex min-w-0 flex-col gap-1 rounded-control border px-4 py-3 ${surface}`}
        >
          <span className={`inline-flex items-center gap-2 ${ink}`}>
            <Icon aria-hidden="true" className="size-4.5 shrink-0" />
            <span className="font-num text-count tabular-nums">{value}</span>
          </span>
          <span className="text-meta font-semibold text-ink">{word}</span>
        </li>
      ))}
    </ul>
  );
}
