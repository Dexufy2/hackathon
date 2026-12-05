import { useId } from 'react';
import { FACT_LABELS, describeCitizen, type Citizen, type ClauseId, type Journey } from '@civic/core';
import { words } from '@constants/copy';
import { FactTag } from '@components/FactTag/FactTag';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { factValueText } from './factValueText';
import { JourneyStepItem, type ClauseSource } from './JourneyStepItem';

// One test citizen: who they are (facts with source tags and the code's labels) beside the route they took through
// one policy version. Stacked when its container is narrower than 560 px, two columns from 560 px.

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
  return (
    <article aria-labelledby={nameId} className={['@container', className].filter(Boolean).join(' ')}>
      <div className="grid gap-4 @min-[560px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @min-[560px]:gap-6">
        <section>
          <h3 id={nameId} className="text-title text-ink">
            {citizen.name} <span className="font-num text-meta font-normal text-ink-muted tabular-nums">{citizen.id}</span>
          </h3>
          {labels.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {labels.map((label) => (
                <li key={label} className="inline-flex h-6 items-center rounded-tag border border-hairline bg-panel px-2 text-meta text-ink-muted">
                  {label}
                </li>
              ))}
            </ul>
          )}
          <dl className="mt-3 grid gap-2">
            {citizen.facts.map((fact) => (
              <div key={fact.key}>
                <dt className="text-meta text-ink-muted">{FACT_LABELS[fact.key]}</dt>
                <dd className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="text-table font-semibold text-ink">{factValueText(fact)}</span>
                  <FactTag source={fact.source} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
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
        </section>
      </div>
    </article>
  );
}

/** Finds the step where a journey ended without a claim: the first unknown step, or the last failed one; -1 when it can claim. */
function endingStepIndex(journey: Journey): number {
  if (journey.outcome === 'route_open') return -1;
  if (journey.outcome === 'unknown') return journey.steps.findIndex((step) => step.result === 'unknown');
  return journey.steps.findLastIndex((step) => step.result === 'fail');
}
