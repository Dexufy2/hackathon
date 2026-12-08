import { useId } from 'react';
import { ArrowRight, CircleCheck } from 'lucide-react';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { cn } from '@utils/cn';
import type { BarrierView, Headline } from './resultsFacts';
import { resultsWords } from './revisionsCopy';

// The first of Step 6's four executive answers: the headline (what the version resolved, and whether anything
// regressed), then the big before-and-after comparison of who faces a barrier: estimated households from the modelled
// population when the retest has it (with the share of modelled households and the reduction, in conditional words),
// else the evaluated test citizens. Both sides always share one denominator.

const num = (value: number) => value.toLocaleString('en-GB');

interface ResultsHeadlineProps {
  headline: Headline;
  barriers?: BarrierView;
  toVersion: number;
}

/** Shows the headline and the before-and-after barrier comparison. */
export function ResultsHeadline({ headline, barriers, toVersion }: ResultsHeadlineProps) {
  const headingId = useId();
  const success = headline.tone === 'success';
  const Sign = success ? CircleCheck : WarningDiamond;
  return (
    <section
      aria-labelledby={headingId}
      className={cn('rounded-panel border px-5 py-5 design:px-6', success ? 'border-can/35 bg-can-tint/45' : 'border-side-effect/35 bg-side-effect-tint/50')}
    >
      <div className="flex items-start gap-3.5">
        <Sign aria-hidden="true" className={cn('mt-0.5 size-6 shrink-0', success ? 'text-can' : 'text-side-effect')} />
        <div className="min-w-0">
          <h2 id={headingId} className="text-screen text-ink tabular-nums">{headline.title}</h2>
          <p className="mt-1 text-body font-semibold text-ink">{headline.detail}</p>
        </div>
      </div>
      {barriers && <BarrierComparisonView barriers={barriers} toVersion={toVersion} />}
    </section>
  );
}

/** Draws Before and After side by side, the change under them, and what the numbers are. */
function BarrierComparisonView({ barriers, toVersion }: { barriers: BarrierView; toVersion: number }) {
  const modelled = barriers.kind === 'modelled';
  const sides = modelled
    ? [
        { label: resultsWords.before(barriers.comparison.before.version), value: num(barriers.comparison.before.households), sub: resultsWords.ofModelled(barriers.comparison.before.pctOfModelled) },
        { label: resultsWords.after(barriers.comparison.after.version), value: num(barriers.comparison.after.households), sub: resultsWords.ofModelled(barriers.comparison.after.pctOfModelled) },
      ]
    : [
        { label: resultsWords.before(barriers.comparison.baselineVersion), value: num(barriers.comparison.before), sub: resultsWords.ofScenarios(barriers.comparison.total) },
        { label: resultsWords.after(toVersion), value: num(barriers.comparison.after), sub: resultsWords.ofScenarios(barriers.comparison.total) },
      ];
  const [before, after] = sides;
  return (
    <div className="mt-5 rounded-control border border-hairline bg-panel px-4 py-4 sm:px-5">
      <h3 className="text-title text-ink">{modelled ? resultsWords.impactTitle : resultsWords.citizensTitle}</h3>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
        {before && <Side {...before} />}
        <ArrowRight aria-hidden="true" className="size-5 text-ink-muted" />
        {after && <Side {...after} emphasis />}
      </div>
      <p className="mt-4 border-t border-hairline pt-3 text-body font-semibold text-ink tabular-nums">{changeLine(barriers)}</p>
      <p className="mt-1 max-w-[80ch] text-meta text-ink-muted">
        {modelled ? resultsWords.modelledNote(barriers.comparison.modelledHouseholds) : resultsWords.scenarioNote}
      </p>
    </div>
  );
}

/** One side of the comparison: its version, the big number and what it is out of. */
function Side({ label, value, sub, emphasis = false }: { label: string; value: string; sub: string; emphasis?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-meta font-semibold text-ink-muted">{label}</p>
      <p className={cn('mt-0.5 font-num text-[1.75rem] leading-9 font-semibold tabular-nums sm:text-[2.25rem] sm:leading-11', emphasis ? 'text-signboard' : 'text-ink')}>
        {value}
      </p>
      <p className="text-meta text-ink-muted tabular-nums">{sub}</p>
    </div>
  );
}

/** Says how the number moved: fewer, more or the same, with the reduction for modelled households. */
function changeLine(barriers: BarrierView): string {
  if (barriers.kind === 'modelled') {
    const { fewerHouseholds, reductionPct } = barriers.comparison;
    if (fewerHouseholds > 0) return resultsWords.fewer(fewerHouseholds, reductionPct);
    return fewerHouseholds < 0 ? resultsWords.more(-fewerHouseholds) : resultsWords.same;
  }
  const fewer = barriers.comparison.before - barriers.comparison.after;
  if (fewer > 0) return resultsWords.fewerScenarios(fewer);
  return fewer < 0 ? resultsWords.moreScenarios(-fewer) : resultsWords.sameScenarios;
}
