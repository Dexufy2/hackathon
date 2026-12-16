import { useState, type Ref } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { Outcome, OutcomeBreakdown, PopulationImpact, VulnerableGroupImpact } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { assumedCoverageWords } from '@constants/copy';
import { assumedBarriersSentence, assumedReason, assumedTableNote, canClaimUnknown, isUpperBound } from '@utils/assumedCoverage';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';
import { allHouseholdsUnclear, type UnmodelledClause } from './overviewFacts';
import { Limits } from './OverviewTab';
import { DistributionBar, EvidenceLabel, Facts, OutcomeWord, Section } from './Step3Parts';
import { OUTCOME_ORDER, assumedShareTexts, formatCount, formatPct, outcomeDefinitions, overviewWords, populationWords as w } from './testRunCopy';

// The Population impact tab: the statistical engine's analysis. The outcome distribution with the one set of
// definitions (Blocked meets, or is assumed to meet, the conditions but faces a barrier; Not covered falls outside the policy), the vulnerable
// groups in a sortable table that is never totalled because groups overlap, the state-level breakdown, and the
// denominator, datasets, year, weighting and limits behind every figure.

export interface PopulationImpactTabProps {
  impact?: PopulationImpact;
  places: string;
  unmodelled: UnmodelledClause[];
  /** Why there is no estimate, when there is none. */
  noEstimateReason: string;
  methodologyRef?: Ref<HTMLElement>;
}

const KEYS: Record<Outcome, keyof OutcomeBreakdown> = { route_open: 'eligible', blocked: 'blocked', excluded: 'notCovered', unknown: 'unclear' };

type SortKey = 'label' | 'projectedHouseholds' | 'eligible' | 'blocked';

/** Shows the Population impact tab. */
export function PopulationImpactTab({ impact, places, unmodelled, noEstimateReason, methodologyRef }: PopulationImpactTabProps) {
  if (!impact) {
    return (
      <div className="grid gap-8">
        <EmptyState title={w.noEstimate} body={noEstimateReason} className="px-0 py-2" />
        <Limits unmodelled={unmodelled} />
      </div>
    );
  }
  const shares = Object.fromEntries(OUTCOME_ORDER.map((outcome) => [outcome, impact.overall[KEYS[outcome]].pct])) as Record<Outcome, number>;
  const barriers = assumedBarriersSentence(impact);
  const reason = assumedReason(impact);
  const tableNote = assumedTableNote(impact);
  return (
    <div className="grid gap-8">
      <Section title={w.distributionHeading} aside={<EvidenceLabel kind="modelled" />}>
        <DistributionBar shares={shares} label={`${formatCount(impact.totalHouseholds)} households · ${places} · DOSM ${impact.dataYear}`} values={assumedShareTexts(impact)} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-left text-table">
            <thead>
              <tr className="border-b border-hairline text-meta text-ink-muted">
                <th scope="col" className="py-2 pr-4 font-semibold">{w.outcomeColumn}</th>
                <th scope="col" className="py-2 pr-4 font-semibold">{w.definitionColumn}</th>
                <th scope="col" className="py-2 pr-4 text-right font-semibold">{w.householdsColumn}</th>
                <th scope="col" className="py-2 text-right font-semibold">{w.shareColumn}</th>
              </tr>
            </thead>
            <tbody>
              {OUTCOME_ORDER.map((outcome) => {
                const count = impact.overall[KEYS[outcome]];
                const upTo = outcome === 'blocked' && isUpperBound(impact) ? `${assumedCoverageWords.upTo} ` : '';
                return (
                  <tr key={outcome} className="border-b border-hairline/70 align-top last:border-b-0">
                    <th scope="row" className="py-2.5 pr-4 text-left font-normal whitespace-nowrap"><OutcomeWord outcome={outcome} /></th>
                    <td className="py-2.5 pr-4 text-ink-muted">{outcomeDefinitions[outcome].definition}</td>
                    {outcome === 'route_open' && canClaimUnknown(impact) ? (
                      <td colSpan={2} className="py-2.5 text-right text-ink">{assumedCoverageWords.canClaim}</td>
                    ) : (
                      <>
                        <td className={cn(figureTextClass, 'py-2.5 pr-4 text-right text-ink')}>{`${upTo}${formatCount(count.households)}`}</td>
                        <td className={cn(figureTextClass, 'py-2.5 text-right text-ink')}>{`${upTo}${formatPct(count.pct)}`}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {barriers && <p className="max-w-[72ch] text-table text-ink">{barriers}</p>}
        {reason && <p className="max-w-[72ch] text-table text-ink-muted">{reason}</p>}
      </Section>
      <GroupTable groups={impact.vulnerableGroups.filter((group) => group.sampleSize > 0)} undecided={allHouseholdsUnclear(impact)} note={tableNote} />
      <StateTable impact={impact} note={tableNote} />
      <section ref={methodologyRef} tabIndex={-1} aria-labelledby="test-methodology" className="grid gap-3 outline-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="test-methodology" className="text-title text-ink">{w.methodHeading}</h3>
          <EvidenceLabel kind="official" />
        </div>
        <Facts
          items={[
            { term: w.method.denominator, value: w.method.denominatorValue(impact.totalHouseholds, places) },
            { term: w.method.dataset, value: w.method.datasetValue },
            { term: w.method.year, value: <span className={figureTextClass}>{impact.dataYear}</span> },
            { term: w.method.profiles, value: w.method.profilesValue(impact.sampleSize) },
            { term: w.method.weighting, value: w.method.weightingValue },
            { term: w.method.evaluation, value: w.method.evaluationValue },
            { term: w.method.intervals, value: w.method.intervalsValue },
          ]}
        />
        {impact.caveat && <p className="text-meta text-ink-muted">{impact.caveat}</p>}
      </section>
      <Limits unmodelled={unmodelled} />
    </div>
  );
}

/** Reads the value a group sorts by. */
function sortValue(group: VulnerableGroupImpact, key: SortKey): string | number {
  if (key === 'label') return group.label;
  if (key === 'projectedHouseholds') return group.projectedHouseholds;
  return group.outcomes[key].pct;
}

/** The vulnerable groups, sortable by name, households, Can claim or Blocked; there is deliberately no total row. One
 * note instead when every household in the estimate is Unclear (undecided), since rows of 0.0% would read as no one
 * facing barriers. The note, when given, says which columns rest on households assumed to qualify. */
function GroupTable({ groups, undecided, note }: { groups: VulnerableGroupImpact[]; undecided: boolean; note?: string }) {
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'blocked', descending: true });
  if (groups.length === 0) return null;
  if (undecided) {
    return (
      <Section title={w.groupsHeading} aside={<EvidenceLabel kind="modelled" />}>
        <p className="text-table text-ink">{overviewWords.undecidedGroups}</p>
      </Section>
    );
  }
  const sorted = [...groups].sort((a, b) => {
    const x = sortValue(a, sort.key);
    const y = sortValue(b, sort.key);
    const order = typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y) : Number(x) - Number(y);
    return sort.descending ? -order : order;
  });
  const columns: { key: SortKey; label: string; numeric: boolean }[] = [
    { key: 'label', label: w.groupColumn, numeric: false },
    { key: 'projectedHouseholds', label: w.projectedColumn, numeric: true },
    { key: 'eligible', label: w.canClaimColumn, numeric: true },
    { key: 'blocked', label: w.blockedColumn, numeric: true },
  ];
  const toggle = (key: SortKey) => setSort((current) => ({ key, descending: current.key === key ? !current.descending : key !== 'label' }));
  return (
    <Section title={w.groupsHeading} aside={<EvidenceLabel kind="modelled" />}>
      <p className="text-meta text-ink-muted">{w.groupsLead}</p>
      {note && <p className="text-table text-ink">{note}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] border-collapse text-left text-table">
          <thead>
            <tr className="border-b border-hairline text-meta text-ink-muted">
              {columns.map((column) => {
                const active = sort.key === column.key;
                const Icon = active ? (sort.descending ? ArrowDown : ArrowUp) : ArrowUpDown;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'}
                    className={cn('py-1 font-semibold', column.numeric ? 'pl-3 text-right' : 'pr-3')}
                  >
                    <button
                      type="button"
                      onClick={() => toggle(column.key)}
                      aria-label={w.sortBy(column.label)}
                      className={cn('inline-flex h-8 cursor-pointer items-center gap-1 rounded-control px-1 hover:text-ink', column.numeric && 'flex-row-reverse', active && 'text-ink')}
                    >
                      {column.label}
                      <Icon aria-hidden="true" className="size-3.5" />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((group) => (
              <tr key={group.key} className="border-b border-hairline/70 last:border-b-0">
                <th scope="row" className="py-2.5 pr-3 text-left font-normal text-ink">{group.label}</th>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right text-ink-muted')}>{formatCount(group.projectedHouseholds)}</td>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right font-semibold text-can')}>{formatPct(group.outcomes.eligible.pct)}</td>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right font-semibold text-blocked')}>{formatPct(group.outcomes.blocked.pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

/** The state-level estimates: households, profiles drawn and the four outcome shares per state, with the note on
 * columns that rest on households assumed to qualify. */
function StateTable({ impact, note }: { impact: PopulationImpact; note?: string }) {
  return (
    <Section title={w.geographyHeading} aside={<EvidenceLabel kind="modelled" />}>
      <p className="text-meta text-ink-muted">{w.geographyLead}</p>
      {note && <p className="text-table text-ink">{note}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] border-collapse text-left text-table">
          <thead>
            <tr className="border-b border-hairline text-meta text-ink-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">{w.stateColumn}</th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">{w.householdsColumn}</th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">{w.profilesColumn}</th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">{w.canClaimColumn}</th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">{w.blockedColumn}</th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">{w.notCoveredColumn}</th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">{w.unclearColumn}</th>
            </tr>
          </thead>
          <tbody>
            {impact.byState.map((state) => (
              <tr key={state.state} className="border-b border-hairline/70 last:border-b-0">
                <th scope="row" className="py-2.5 pr-3 text-left font-normal text-ink">{state.stateName}</th>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right text-ink')}>{formatCount(state.totalHouseholds)}</td>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right text-ink-muted')}>{formatCount(state.sampleSize)}</td>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right text-can')}>{formatPct(state.outcomes.eligible.pct)}</td>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right text-blocked')}>{formatPct(state.outcomes.blocked.pct)}</td>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right text-not-covered')}>{formatPct(state.outcomes.notCovered.pct)}</td>
                <td className={cn(figureTextClass, 'py-2.5 pl-3 text-right text-unknown')}>{formatPct(state.outcomes.unclear.pct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
