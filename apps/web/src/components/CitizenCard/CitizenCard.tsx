import { useId } from 'react';
import { FACT_LABELS, describeCitizen, type Citizen, type ClauseId, type Journey } from '@civic/core';
import { citizenBrowserWords, words } from '@constants/copy';
import { AiNotice } from '@components/AiNotice/AiNotice';
import { FactTag } from '@components/FactTag/FactTag';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { factValueText } from './factValueText';
import { JourneyStepItem, type ClauseSource } from './JourneyStepItem';

// One test citizen: who they are (facts with source tags and the code's labels) beside the route they took through
// one policy version. Stacked when its container is narrower than 560 px, two columns from 560 px. Neither column can
// grow past the card: a long unbroken word, such as a URL in a quoted clause, wraps instead of pushing the page sideways.

export type { ClauseSource } from './JourneyStepItem';

interface CitizenCardProps {
  citizen: Citizen;
  journey: Journey;
  /** Looks up a clause's text and page, so the step where the journey ended can quote it. Without it, no quote shows. */
  clauseText?: (clauseId: ClauseId) => ClauseSource | undefined;
  className?: string;
}

/** Shows a citizen's facts beside their journey, with the step where it ended highlighted and its clause quoted. */
export function CitizenCard({ citizen, journey, clauseText, className }: CitizenCardProps) {
  const nameId = useId();
  const journeyId = useId();
  const labels = describeCitizen(citizen);
  const endIndex = endingStepIndex(journey);
  const simulation = journey.simulation;
  const showStory = citizen.story.trim().length > 0 && (simulation !== undefined || citizen.origin === 'stratified' || citizen.origin === 'architect');
  const hasBarriers = Boolean(
    simulation && (simulation.practicalBarriers.length > 0 || (simulation.unclearClauseNote && simulation.unclearClauseNote.trim().length > 0)),
  );
  return (
    <article aria-labelledby={nameId} className={['@container min-w-0 [overflow-wrap:anywhere]', className].filter(Boolean).join(' ')}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 @min-[560px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @min-[560px]:gap-8">
        <section className="min-w-0">
          <h3 id={nameId} className="text-title text-ink">
            {citizen.name} <span className="font-num text-meta font-normal text-ink-muted tabular-nums">{citizen.id}</span>
          </h3>
          {labels.length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {labels.map((label) => (
                <li key={label} className="inline-flex h-6 items-center rounded-tag border border-hairline bg-subtle px-2.5 text-meta text-ink-muted">
                  {label}
                </li>
              ))}
            </ul>
          )}
          <dl className="mt-4 divide-y divide-hairline/70">
            {citizen.facts.map((fact) => (
              <div key={fact.key} className="py-2 first:pt-0 last:pb-0">
                <dt className="text-meta text-ink-muted">{FACT_LABELS[fact.key]}</dt>
                <dd className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="text-table font-semibold text-ink">{factValueText(fact)}</span>
                  <FactTag source={fact.source} />
                </dd>
              </div>
            ))}
          </dl>
          {showStory && (
            <div className="mt-3 border-t border-hairline pt-2.5">
              <p className="text-meta font-semibold text-ink-muted">{citizenBrowserWords.livedContext}</p>
              <p className="mt-1 text-table text-ink">{citizen.story}</p>
            </div>
          )}
          {(simulation || citizen.origin === 'architect') && <AiNotice about="simulation" className="mt-2" />}
        </section>
        <section className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 id={journeyId} className="text-table font-semibold text-ink">{`${words.journeyInVersion} ${journey.version}`}</h4>
            <OutcomeTag outcome={journey.outcome} />
          </div>
          <ol aria-labelledby={journeyId} className="mt-3">
            {journey.steps.map((step, index) => (
              <JourneyStepItem
                key={`${index}-${step.ruleId ?? step.label}`}
                step={step}
                endedWith={index === endIndex ? journey.outcome : undefined}
                quote={index === endIndex && step.clauseId ? clauseText?.(step.clauseId) : undefined}
              />
            ))}
          </ol>
          {hasBarriers && simulation && (
            <aside className="mt-3 rounded-control border border-hairline bg-paper/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-meta font-semibold text-ink">{citizenBrowserWords.simulationBarriers}</p>
                <span className="inline-flex h-5 items-center rounded-tag border border-hairline bg-panel px-2 text-caption text-ink-muted">
                  {words.suggestedByAi}
                </span>
              </div>
              {simulation.practicalBarriers.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-table text-ink">
                  {simulation.practicalBarriers.map((barrier, idx) => (
                    <li key={`${idx}-${barrier}`}>{barrier}</li>
                  ))}
                </ul>
              )}
              {simulation.unclearClauseNote && simulation.unclearClauseNote.trim().length > 0 && (
                <div className="mt-2 border-t border-hairline pt-2">
                  <p className="text-meta font-semibold text-ink-muted">{citizenBrowserWords.unclearClause}</p>
                  <p className="mt-0.5 text-table text-ink">{simulation.unclearClauseNote}</p>
                </div>
              )}
            </aside>
          )}
        </section>
      </div>
    </article>
  );
}

/** Finds the step where a journey ended without a claim, -1 when it can claim: the last failed step, or for an Unclear
 * journey the first unknown step, or the last one when it assumed who is covered and went on to later steps. */
function endingStepIndex(journey: Journey): number {
  if (journey.outcome === 'route_open') return -1;
  if (journey.outcome !== 'unknown') return journey.steps.findLastIndex((step) => step.result === 'fail');
  if (journey.assumed) return journey.steps.findLastIndex((step) => step.result === 'unknown');
  return journey.steps.findIndex((step) => step.result === 'unknown');
}
