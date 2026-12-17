import { useId, type ComponentType, type SVGProps } from 'react';
import { ArrowRight, CircleCheck, OctagonAlert } from 'lucide-react';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { assumedCoverageWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { figureClass } from '@utils/figure';
import type { BarrierView, Headline, HeadlineTone } from './resultsFacts';
import { resultsWords } from './revisionsCopy';

// The first of Step 6's four executive answers: the headline (what the version did to who faces a barrier, and what it
// fixed), then the big before-and-after comparison of who faces a barrier: estimated households from the modelled
// population when the retest has it (with the share of modelled households and the reduction, in conditional words),
// else the evaluated test citizens. Both sides always share one denominator. The colour tells the truth about the
// outcome: positive when fewer face a barrier than in version 1, warning when more do, and amber in between. When
// households were assumed to qualify, both sides are upper bounds and are said so, never as a measured change.
// Regressions keep a line of their own with a warning sign, so a positive headline never hides them. When some
// targeted issues can't be re-checked by rules, the fix count covers only the re-checkable ones and a plain line says
// why the rest can't be, and to run a new test.

const num = (value: number) => value.toLocaleString('en-GB');

const TONE: Record<HeadlineTone, { box: string; ink: string; after: string; Sign: ComponentType<SVGProps<SVGSVGElement>> }> = {
  better: { box: 'border-can/35 bg-can-tint/45', ink: 'text-can', after: 'text-can', Sign: CircleCheck },
  mixed: { box: 'border-side-effect/35 bg-side-effect-tint/50', ink: 'text-side-effect', after: 'text-ink', Sign: WarningDiamond },
  worse: { box: 'border-blocked/35 bg-blocked-tint/50', ink: 'text-blocked', after: 'text-blocked', Sign: OctagonAlert },
};

interface ResultsHeadlineProps {
  headline: Headline;
  barriers?: BarrierView;
  toVersion: number;
}

/** Shows the headline and the before-and-after barrier comparison. */
export function ResultsHeadline({ headline, barriers, toVersion }: ResultsHeadlineProps) {
  const headingId = useId();
  const look = TONE[headline.tone];
  return (
    <section aria-labelledby={headingId} data-tone={headline.tone} className={cn('rounded-panel border px-5 py-5 design:px-6', look.box)}>
      <div className="flex items-start gap-3.5">
        <look.Sign aria-hidden="true" className={cn('mt-0.5 size-6 shrink-0', look.ink)} />
        <div className="grid min-w-0 gap-1">
          <h2 id={headingId} className="text-screen text-balance text-ink tabular-nums">{headline.title}</h2>
          {headline.detail && <p className="max-w-[90ch] text-body font-semibold text-ink">{headline.detail}</p>}
          {headline.recheck && <p className="max-w-[90ch] text-body text-ink tabular-nums">{headline.recheck}</p>}
          {headline.regressions && (
            <p className="flex items-start gap-2 text-body font-semibold text-ink">
              <WarningDiamond aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-side-effect" />
              {headline.regressions}
            </p>
          )}
        </div>
      </div>
      {barriers && <BarrierComparisonView barriers={barriers} toVersion={toVersion} afterInk={look.after} showChange={!headline.barrierLed} />}
    </section>
  );
}

interface BarrierComparisonProps {
  barriers: BarrierView;
  toVersion: number;
  /** The After figure's colour, from the headline's tone. */
  afterInk: string;
  /** Says how the number moved; when the headline already says it, only the reduction is added. */
  showChange: boolean;
}

/** Draws Before and After side by side, the change under them, and what the numbers are. */
function BarrierComparisonView({ barriers, toVersion, afterInk, showChange }: BarrierComparisonProps) {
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
  const line = showChange ? changeLine(barriers) : reductionLine(barriers);
  return (
    <div className="mt-5 rounded-control border border-hairline bg-panel px-4 py-4 sm:px-5">
      <h3 className="text-title text-ink">{titleOf(barriers)}</h3>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
        {before && <Side {...before} ink="text-ink" />}
        <ArrowRight aria-hidden="true" className="size-5 text-ink-muted" />
        {after && <Side {...after} ink={afterInk} />}
      </div>
      {line && <p className="mt-4 border-t border-hairline pt-3 text-body font-semibold text-ink tabular-nums">{line}</p>}
      <p className={cn('max-w-[80ch] text-meta text-ink-muted', line ? 'mt-1' : 'mt-4 border-t border-hairline pt-3')}>
        {noteOf(barriers)}
      </p>
    </div>
  );
}

/** The comparison's title: upper bounds when households were assumed to qualify, else estimated households or test citizens. */
function titleOf(barriers: BarrierView): string {
  if (barriers.kind === 'scenarios') return resultsWords.citizensTitle;
  return barriers.upperBound ? resultsWords.upperBoundTitle : resultsWords.impactTitle;
}

/** What the numbers are: upper bounds, a modelled estimate, or the same test citizens replayed. */
function noteOf(barriers: BarrierView): string {
  if (barriers.kind === 'scenarios') return resultsWords.scenarioNote;
  return barriers.upperBound ? assumedCoverageWords.changeNote : resultsWords.modelledNote(barriers.comparison.modelledHouseholds);
}

/** One side of the comparison: its version, the big number and what it is out of. */
function Side({ label, value, sub, ink }: { label: string; value: string; sub: string; ink: string }) {
  return (
    <div className="min-w-0">
      <p className="text-meta font-semibold text-ink-muted">{label}</p>
      <p className={cn(figureClass, 'mt-1 text-[1.75rem] leading-9 sm:text-[2.25rem] sm:leading-11', ink)}>{value}</p>
      <p className="text-meta text-ink-muted tabular-nums">{sub}</p>
    </div>
  );
}

/** The reduction alone, for modelled households, when the headline already says how many fewer face a barrier. None
 * for upper bounds: a fall in a bound is no measured reduction. */
function reductionLine(barriers: BarrierView): string | undefined {
  if (barriers.kind !== 'modelled' || barriers.upperBound) return undefined;
  const { fewerHouseholds, reductionPct, before } = barriers.comparison;
  return fewerHouseholds > 0 && reductionPct !== null ? resultsWords.reduction(reductionPct, before.version) : undefined;
}

/** Says how the number moved: fewer, more or the same, with the reduction for modelled households; for upper bounds,
 * only how the limit moved. */
function changeLine(barriers: BarrierView): string {
  if (barriers.kind === 'modelled' && barriers.upperBound) {
    const { fewerHouseholds } = barriers.comparison;
    if (fewerHouseholds > 0) return resultsWords.boundLower(fewerHouseholds);
    return fewerHouseholds < 0 ? resultsWords.boundHigher(-fewerHouseholds) : resultsWords.boundSame;
  }
  if (barriers.kind === 'modelled') {
    const { fewerHouseholds, reductionPct } = barriers.comparison;
    if (fewerHouseholds > 0) return resultsWords.fewer(fewerHouseholds, reductionPct);
    return fewerHouseholds < 0 ? resultsWords.more(-fewerHouseholds) : resultsWords.same;
  }
  const fewer = barriers.comparison.before - barriers.comparison.after;
  if (fewer > 0) return resultsWords.fewerScenarios(fewer);
  return fewer < 0 ? resultsWords.moreScenarios(-fewer) : resultsWords.sameScenarios;
}
