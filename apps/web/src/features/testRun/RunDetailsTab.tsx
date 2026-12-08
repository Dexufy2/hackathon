import type { AiCall, Population, PopulationImpact, Run } from '@civic/core';
import { RoundStepper } from './SimulationProgressPanel';
import { savedRoundStatuses } from './runProgress';
import type { CitizenMix, UnmodelledClause } from './overviewFacts';
import { EvidenceLabel, Facts, Section } from './Step3Parts';
import { formatCount, formatTime, formatTimestamp, formatUsd, overviewWords, plural, runDetailWords as w } from './testRunCopy';

// The Run details tab: everything technical, moved off the policymaker's overview. Run metadata, the population and
// datasets, each engine's configuration, a timestamped log of what the backend recorded (the run's start and every AI
// call it billed), the actual recorded cost, and the run's limitations.

export interface RunDetailsTabProps {
  run: Run;
  impact?: PopulationImpact;
  population?: Population;
  places: string;
  mix: CitizenMix;
  calls: AiCall[];
  unmodelled: UnmodelledClause[];
}

/** Shows the Run details tab. */
export function RunDetailsTab({ run, impact, population, places, mix, calls, unmodelled }: RunDetailsTabProps) {
  const models = [...new Set(calls.map((call) => w.modelNames(call.modelId)))];
  const judged = calls.filter((call) => call.purpose === 'citizen judgement').length;
  const sampling = mix.byRound.map(({ round, count }) => `${plural(count, 'citizen')} in round ${round}`);
  const limits = [
    w.limits.syntheticOnly,
    ...(impact ? [w.limits.caveat] : []),
    w.limits.assumed,
    ...unmodelled.map((clause) => overviewWords.clauseLimit(clause.clauseId, clause.summary)),
    overviewWords.schemaLimit,
    ...(run.status === 'incomplete' ? [w.limits.incomplete] : []),
  ];

  return (
    <div className="grid gap-8">
      <Section title={w.metaHeading}>
        <Facts
          items={[
            { term: w.runId, value: <span className="font-num tabular-nums">{run.id}</span> },
            { term: w.version, value: String(run.version) },
            { term: w.started, value: <span className="font-num tabular-nums">{formatTimestamp(run.startedAt)}</span> },
            { term: w.status, value: w.statusValue[run.status] ?? run.status },
            ...(run.stopReason ? [{ term: w.stopReason, value: run.stopReason }] : []),
            { term: w.rounds, value: `${run.rounds} of up to 3` },
          ]}
        />
        <RoundStepper rounds={savedRoundStatuses(run)} />
      </Section>

      <Section title={w.populationHeading} aside={<EvidenceLabel kind="official" />}>
        <Facts
          items={[
            { term: w.mode, value: population ? (w.modeValue[population.mode] ?? population.mode) : '—' },
            { term: w.regions, value: places || '—' },
            { term: w.sampling, value: sampling.length > 0 ? w.samplingValue(sampling) : '—' },
          ]}
        />
      </Section>

      <Section title={w.statisticalHeading} aside={<EvidenceLabel kind="modelled" />}>
        {impact ? (
          <Facts
            items={[
              { term: w.profiles, value: formatCount(impact.sampleSize) },
              { term: w.weighting, value: w.weightingValue },
              { term: w.dataYear, value: <span className="font-num tabular-nums">{impact.dataYear}</span> },
            ]}
          />
        ) : (
          <p className="text-table text-ink-muted">{w.notRun}</p>
        )}
      </Section>

      <Section title={w.aiHeading} aside={<EvidenceLabel kind="simulated" />}>
        <Facts
          items={[
            { term: w.models, value: models.length > 0 ? models.join(', ') : w.noCalls },
            { term: w.simulated, value: formatCount(mix.simulated) },
            { term: w.proposed, value: formatCount(mix.proposed) },
            { term: w.judged, value: formatCount(judged) },
          ]}
        />
      </Section>

      <Section title={w.logHeading}>
        <p className="text-meta text-ink-muted">{w.logLead}</p>
        <div className="max-h-[28rem] overflow-auto rounded-panel border border-hairline" tabIndex={0} role="region" aria-label={w.logHeading}>
          <table className="w-full min-w-[34rem] border-collapse text-left text-table">
            <thead className="sticky top-0 bg-subtle">
              <tr className="border-b border-hairline text-meta text-ink-muted">
                <th scope="col" className="px-3 py-2 font-semibold">{w.logTime}</th>
                <th scope="col" className="px-3 py-2 font-semibold">{w.logEvent}</th>
                <th scope="col" className="px-3 py-2 font-semibold">{w.logModel}</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">{w.logCost}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-hairline/70">
                <td className="px-3 py-2 font-num tabular-nums text-ink-muted">{formatTime(run.startedAt)}</td>
                <td className="px-3 py-2 text-ink">{w.logStarted}</td>
                <td className="px-3 py-2 text-ink-muted">—</td>
                <td className="px-3 py-2 text-right text-ink-muted">—</td>
              </tr>
              {calls.map((call) => (
                <tr key={call.id} className="border-b border-hairline/70 last:border-b-0">
                  <td className="px-3 py-2 font-num tabular-nums text-ink-muted">{formatTime(call.at)}</td>
                  <td className="px-3 py-2 text-ink">{w.purposes[call.purpose] ?? call.purpose}</td>
                  <td className="px-3 py-2 text-ink-muted">{w.modelNames(call.modelId)}</td>
                  <td className="px-3 py-2 text-right font-num tabular-nums text-ink">{formatUsd(call.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {calls.length === 0 && <p className="text-meta text-ink-muted">{w.noCalls}</p>}
      </Section>

      <Section title={w.costHeading}>
        <p className="font-num text-table tabular-nums text-ink">{w.costValue(run.costUsd)}</p>
      </Section>

      <Section title={w.limitsHeading}>
        <ul className="grid list-disc gap-1 pl-5 text-table text-ink">
          {limits.map((limit) => <li key={limit}>{limit}</li>)}
        </ul>
      </Section>
    </div>
  );
}
