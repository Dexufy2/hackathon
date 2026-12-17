import type { ComponentType, SVGProps } from 'react';
import { CirclePlus, SquareCheck } from 'lucide-react';
import type { RetestResult } from '@civic/core';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { BlockedSign } from '@components/OutcomeTag/OutcomeSigns';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';
import { movedWords } from './revisionsCopy';

// The four counts of a retest on the "How each test citizen moved" tab, as KPI cards: test citizens who can now claim,
// who are still blocked, the regressions and the new issues. The words differ from the issue counts above them ("Issues
// fixed") so the same word never counts two different things, and Regressions and New issues take the scorecard's own
// numbers, so they always match the counts at the top of the page. 2×2 on narrow widths, 4-up on standard screens.

interface Count {
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  ink: string;
  surface: string;
  value: number;
  word: string;
  /** Which move the count is, when the word alone could be read as the chart's box total below. */
  note?: string;
}

interface RetestCountsProps {
  result: RetestResult;
  /** The scorecard's regressions: test citizens who lost their claim, less the ones recorded as intended. */
  regressions: number;
  /** The scorecard's new issues. */
  newIssues: number;
  className?: string;
}

/** Lists the four counts in the strip's order. */
function countsOf({ result, regressions, newIssues }: RetestCountsProps): Count[] {
  const { fromVersion, toVersion } = result;
  return [
    { Icon: SquareCheck, ink: 'text-can', surface: 'border-can/25 bg-can-tint/45', value: result.counts.fixed, word: movedWords.canClaimNow, note: movedWords.canClaimNowFrom(fromVersion) },
    { Icon: BlockedSign, ink: 'text-blocked', surface: 'border-blocked/25 bg-blocked-tint/45', value: result.counts.still_broken, word: movedWords.stillBlocked, note: movedWords.stillBlockedFrom(fromVersion, toVersion) },
    { Icon: WarningDiamond, ink: 'text-side-effect', surface: 'border-side-effect/25 bg-side-effect-tint/55', value: regressions, word: movedWords.regressions },
    { Icon: CirclePlus, ink: 'text-ink-muted', surface: 'border-hairline bg-subtle', value: newIssues, word: movedWords.newIssues },
  ];
}

/** Shows the retest's four counts as KPI cards with sign, number and word. */
export function RetestCounts(props: RetestCountsProps) {
  return (
    <ul aria-label={movedWords.label} className={cn('grid grid-cols-2 gap-3 sm:grid-cols-4', props.className)}>
      {countsOf(props).map(({ Icon, ink, surface, value, word, note }) => (
        <li key={word} className={cn('flex min-w-0 flex-col gap-1 rounded-control border px-4 py-3', surface)}>
          <span className={cn('inline-flex items-center gap-2', ink)}>
            <Icon aria-hidden="true" className="size-4.5 shrink-0" />
            <span className={cn(figureClass, 'text-count')}>{value}</span>
          </span>
          <span className="text-meta font-semibold text-ink">{word}</span>
          {note && <span className="-mt-1 text-caption text-ink-muted">{note}</span>}
        </li>
      ))}
    </ul>
  );
}
