import type { Outcome, PopulationImpact, RunResponse as Run } from '@civic/core';
import { Button } from '@components/ui/button';
import { assumedCoverageWords } from '@constants/copy';
import { outcomeTones, statusClassNames } from '@constants/theme';
import { assumedBarriersSentence, assumedReason, canClaimUnknown, isUpperBound } from '@utils/assumedCoverage';
import { cn } from '@utils/cn';
import { figureClass, figureTextClass } from '@utils/figure';
import { allHouseholdsUnclear, mostAffected, type CitizenMix, type IssueSummary, type UnmodelledClause } from './overviewFacts';
import type { CoverageSummary } from './scenarioCoverage';
import { DistributionBar, EvidenceLabel, Figure, OutcomeWord, Section } from './Step3Parts';
import { OUTCOME_ORDER, assumedShareTexts, formatCount, formatPct, overviewGroupWords, overviewWords as w } from './testRunCopy';

// The Overview tab, the completed screen's default: population impact, the most affected groups, how much was
// covered, the evidence status and what was not modelled, then the two next steps. The executive summary with the
// critical risks sits above the tabs, so this tab is about the scale and the strength of the evidence.

export interface OverviewTabProps {
  run: Run;
  impact?: PopulationImpact;
  issues: IssueSummary;
  sample: Record<Outcome, number>;
  coverage: CoverageSummary;
  mix: CitizenMix;
  places: string;
  unmodelled: UnmodelledClause[];
  onViewMethodology: () => void;
}

const IMPACT_KEYS: Record<Outcome, keyof PopulationImpact['overall']> = {
  route_open: 'eligible', blocked: 'blocked', excluded: 'notCovered', unknown: 'unclear',
};

/** Shows the Overview tab. */
export function OverviewTab(props: OverviewTabProps) {
  const { run, impact, issues, sample, coverage, mix, places, unmodelled, onViewMethodology } = props;
  return (
    <div className="grid gap-8">
      {impact ? <ImpactSummary impact={impact} places={places} /> : <SampleSummary sample={sample} />}
      {impact && <AffectedGroups impact={impact} />}
      <Section title={w.coverageHeading}>
        <dl className={cn('grid overflow-hidden rounded-panel border border-hairline sm:divide-x sm:divide-hairline max-sm:divide-y max-sm:divide-hairline', impact ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
          {impact && <Figure value={formatCount(impact.sampleSize)} label={w.coverageHouseholds} />}
          <Figure value={formatCount(mix.total)} label={w.coverageCitizens} note={mixNote(mix)} />
          <Figure value={`${run.rounds}`} label={w.coverageRounds} note={roundsNote(run)} />
        </dl>
        <ul className="grid gap-1 text-table text-ink">
          <li>{w.scenariosLine(coverage.tested + coverage.inconclusive, coverage.testable, coverage.inconclusive)}</li>
          {coverage.insufficient > 0 && <li className="text-ink-muted">{w.noDataLine(coverage.insufficient)}</li>}
        </ul>
      </Section>
      <Section title={w.evidenceHeading} aside={<EvidenceLabel kind="potential" />}>
        <ul className="grid gap-1 text-table text-ink">
          <li>{w.evidenceConfirmed(issues.confirmed)}</li>
          <li>{w.evidenceJudgement(issues.judgement)}</li>
        </ul>
      </Section>
      <Limits unmodelled={unmodelled} />
      <div className="border-t border-hairline pt-5">
        <Button type="button" variant="outline" onClick={onViewMethodology}>{w.viewMethodology}</Button>
      </div>
    </div>
  );
}

/** Says where the citizens came from, as in "100 in round 1 · 24 added in rounds 2–3". */
function mixNote(mix: CitizenMix): string | undefined {
  const first = mix.byRound.find((entry) => entry.round === 1)?.count ?? 0;
  const later = mix.total - first;
  if (later <= 0) return undefined;
  return `${formatCount(first)} in round 1 · ${formatCount(later)} added in later rounds`;
}

/** Says why a finished run played fewer than three rounds. */
function roundsNote(run: Run): string | undefined {
  if (run.status === 'done' && run.rounds < 3) return `of up to 3 · ${run.stopReason || 'Further rounds not required'}`;
  return run.status === 'incomplete' ? 'of up to 3 · stopped early' : 'of up to 3';
}

/** The four modelled outcomes, their households, the bar and the conditional sentence. Where households were only
 * assumed to qualify, Can claim says it can't be estimated and Blocked reads as an upper bound (utils/assumedCoverage). */
function ImpactSummary({ impact, places }: { impact: PopulationImpact; places: string }) {
  const shares = Object.fromEntries(OUTCOME_ORDER.map((outcome) => [outcome, impact.overall[IMPACT_KEYS[outcome]].pct])) as Record<Outcome, number>;
  const undecided = allHouseholdsUnclear(impact);
  const reason = assumedReason(impact);
  return (
    <Section title={w.impactHeading} aside={<EvidenceLabel kind="modelled" />}>
      <p className="text-meta text-ink-muted">{w.impactBasis(impact.totalHouseholds, places, impact.dataYear)}</p>
      <dl className="grid grid-cols-2 overflow-hidden rounded-panel border border-hairline sm:grid-cols-4 sm:divide-x sm:divide-hairline max-sm:gap-px max-sm:bg-hairline">
        {OUTCOME_ORDER.map((outcome) => <ImpactTile key={outcome} impact={impact} outcome={outcome} />)}
      </dl>
      <DistributionBar shares={shares} label={w.distributionLabel} compact values={assumedShareTexts(impact)} />
      <p className="max-w-[72ch] text-table text-ink">
        {undecided ? w.undecidedBarriers : assumedBarriersSentence(impact) ?? w.blockedSentence(impact.overall.blocked.households, impact.overall.blocked.pct)}
      </p>
      {reason && <p className="max-w-[72ch] text-table text-ink-muted">{reason}</p>}
    </Section>
  );
}

/** One outcome's share and households; Can claim's qualifier in their place when it can't be estimated. */
function ImpactTile({ impact, outcome }: { impact: PopulationImpact; outcome: Outcome }) {
  const count = impact.overall[IMPACT_KEYS[outcome]];
  const unknown = outcome === 'route_open' && canClaimUnknown(impact);
  const upTo = outcome === 'blocked' && isUpperBound(impact);
  return (
    <div className="grid min-w-0 content-start gap-1 bg-panel px-4 py-4">
      <dt className="text-meta"><OutcomeWord outcome={outcome} /></dt>
      {unknown ? (
        <dd className="text-table text-ink">{assumedCoverageWords.canClaim}</dd>
      ) : (
        <>
          <dd className={cn(figureClass, 'text-count', statusClassNames[outcomeTones[outcome]].ink)}>
            {upTo && <span className="mr-1.5 align-middle font-sans text-meta font-semibold tracking-normal">{assumedCoverageWords.upTo}</span>}
            {formatPct(count.pct)}
          </dd>
          <dd className={cn(figureTextClass, 'text-table text-ink-muted')}>{`${formatCount(count.households)} households`}</dd>
        </>
      )}
    </div>
  );
}

/** Outcomes across the simulated citizens, when there is no population estimate. */
function SampleSummary({ sample }: { sample: Record<Outcome, number> }) {
  const total = OUTCOME_ORDER.reduce((sum, outcome) => sum + sample[outcome], 0);
  return (
    <Section title={w.sampleHeading} aside={<EvidenceLabel kind="simulated" />}>
      <dl className="grid grid-cols-2 overflow-hidden rounded-panel border border-hairline sm:grid-cols-4 sm:divide-x sm:divide-hairline max-sm:gap-px max-sm:bg-hairline">
        {OUTCOME_ORDER.map((outcome) => (
          <div key={outcome} className="grid min-w-0 content-start gap-1 bg-panel px-4 py-4">
            <dt className="text-meta"><OutcomeWord outcome={outcome} /></dt>
            <dd className={cn(figureClass, 'text-count', statusClassNames[outcomeTones[outcome]].ink)}>{formatCount(sample[outcome])}</dd>
            <dd className={cn(figureTextClass, 'text-table text-ink-muted')}>{formatPct(total > 0 ? (sample[outcome] / total) * 100 : 0)}</dd>
          </div>
        ))}
      </dl>
      <DistributionBar shares={sample} label={w.distributionLabel} compact />
      <p className="text-meta text-ink-muted">{w.sampleBasis(total)}</p>
    </Section>
  );
}

/** The vulnerable groups ranked by their blocked share, as labelled bars; never added together. One note instead when
 * every household in the estimate is Unclear, since a row of 0.0% would read as no one facing barriers. */
function AffectedGroups({ impact }: { impact: PopulationImpact }) {
  const groups = mostAffected(impact);
  if (groups.length === 0) return null;
  if (allHouseholdsUnclear(impact)) {
    return (
      <Section title={w.groupsHeading} aside={<EvidenceLabel kind="modelled" />}>
        <p className="text-table text-ink">{w.undecidedGroups}</p>
      </Section>
    );
  }
  const top = Math.max(...groups.map((group) => group.outcomes.blocked.pct), 1);
  // Rows carry no assumption of their own, so when the estimate's Blocked figure is an upper bound, every row's is.
  const upTo = isUpperBound(impact);
  return (
    <Section title={w.groupsHeading} aside={<EvidenceLabel kind="modelled" />}>
      <ul className="grid gap-2.5">
        {groups.map((group) => (
          <li key={group.key} className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(10rem,14rem)_minmax(0,1fr)_auto]">
            <span className="text-table text-ink">{group.label}</span>
            <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-tag bg-disabled">
              <span className="block h-full rounded-tag bg-blocked" style={{ width: `${(group.outcomes.blocked.pct / top) * 100}%` }} />
            </span>
            <span className={cn('text-table text-ink sm:min-w-[11.5rem] sm:text-right', !upTo && 'whitespace-nowrap')}>
              {upTo && `${assumedCoverageWords.upTo} `}
              <span className={cn(figureTextClass, 'font-semibold')}>{formatPct(group.outcomes.blocked.pct)}</span>
              {` ${upTo ? assumedCoverageWords.ifQualify : overviewGroupWords.couldFace}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-meta text-ink-muted">{w.groupsNote}</p>
    </Section>
  );
}

/** What the run could not apply: clauses with no checkable rule, and requirements no fact can check. Nothing when none. */
export function Limits({ unmodelled }: { unmodelled: UnmodelledClause[] }) {
  if (unmodelled.length === 0) return null;
  return (
    <Section title={w.limitsHeading}>
      <div className="grid gap-2 rounded-panel border border-side-effect/30 bg-side-effect-tint/60 px-4 py-3.5">
        <p className="text-table text-ink">{w.limitsLead}</p>
        <ul className="grid list-disc gap-1 pl-5 text-table text-ink">
          {unmodelled.map((clause, index) => (
            <li key={`${clause.clauseId}-${index}`}>{w.clauseLimit(clause.clauseId, clause.summary)}</li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
