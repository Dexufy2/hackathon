import { useId, type ReactNode } from 'react';
import { ChartColumn, ChevronDown, Clock, CircleMinus, UsersRound, type LucideIcon } from 'lucide-react';
import { populationWords } from '@constants/copy';
import { cn } from '@utils/cn';
import type { PopulationMode } from './populationTypes';

// What Start simulation will run, said before the officer commits: two engines side by side, the statistical model
// (how many) and the AI citizen simulation (what gets in the way), with the honest caveat that neither is an observed
// outcome, the AI usage and time notes, and a methodology disclosure. For a custom list it says plainly that the
// 10,000-household DOSM model is skipped and only the uploaded rows are evaluated. Start simulation's description
// points here, so a screen reader hears the plan with the button.

const w = populationWords;

export interface SimulationPlanProps {
  mode: PopulationMode;
  /** The chosen places' names (official data), joined for a sentence; null when none are chosen. */
  places: string | null;
  /** The custom list's usable rows; null until its check has counted them. */
  rows: number | null;
  /** The id Start simulation's aria-describedby points at. */
  summaryId: string;
}

/** Shows the simulation plan: the two engine cards, the caveat, the AI usage and time notes, and the methodology. */
export function SimulationPlan({ mode, places, rows, summaryId }: SimulationPlanProps) {
  const headingId = useId();
  const own = mode === 'private';
  return (
    <section aria-labelledby={headingId} data-simulation-plan className="rounded-panel border border-hairline bg-panel px-5 py-5 design:px-6">
      <div id={summaryId}>
        <h2 id={headingId} className="text-section text-ink">{w.planHeading}</h2>
        <p className="mt-1 text-body text-ink-muted">{w.planLead}</p>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {own ? (
            <EngineCard Icon={CircleMinus} title={w.statsTitle} skipped count={w.statsSkipped}>
              <p className="text-table text-ink">{w.statsSkippedLine}</p>
            </EngineCard>
          ) : (
            <EngineCard Icon={ChartColumn} title={w.statsTitle} question={w.statsQuestion} count={w.statsCount} unit={w.statsUnit} power={w.statsPower}>
              <Points items={w.statsLines} />
              {places && <p className="mt-3 text-meta text-ink-muted">{w.statsWhere(places)}</p>}
            </EngineCard>
          )}
          {own ? (
            <EngineCard Icon={UsersRound} title={w.ownTitle} question={w.aiQuestion} count={w.ownCount(rows)} unit={w.ownUnit(rows)} power={w.ownPower}>
              <Points items={w.ownLines} />
            </EngineCard>
          ) : (
            <EngineCard Icon={UsersRound} title={w.aiTitle} question={w.aiQuestion} count={w.aiCount} unit={w.aiUnit} power={w.aiPower}>
              <Points items={w.aiLines} />
              <p className="mt-3 text-meta text-ink-muted">{w.aiRounds}</p>
            </EngineCard>
          )}
        </div>

        <p className="mt-4 max-w-policy text-table text-ink">{own ? w.caveatOwn : w.caveat}</p>
        <p className="mt-2 flex items-start gap-2 text-meta text-ink-muted">
          <Clock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>{`${w.usesAi} ${w.planTime}`}</span>
        </p>
      </div>

      <details className="group mt-4 border-t border-hairline pt-3">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-table font-semibold text-signboard [&::-webkit-details-marker]:hidden">
          {w.methodologyToggle}
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <dl className="mt-3 grid max-w-policy gap-3">
          {w.methodology.map((item) => (
            <div key={item.title}>
              <dt className="text-table font-semibold text-ink">{item.title}</dt>
              <dd className="mt-0.5 text-table text-ink-muted">{item.body}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}

interface EngineCardProps {
  Icon: LucideIcon;
  title: string;
  question?: string;
  count: string;
  unit?: string;
  power?: string;
  /** True when this engine doesn't run for the chosen population. */
  skipped?: boolean;
  children: ReactNode;
}

/** One engine: its name and question, the headline count, what powers it, and what it measures. */
function EngineCard({ Icon, title, question, count, unit, power, skipped = false, children }: EngineCardProps) {
  return (
    <div data-engine={title} data-skipped={skipped || undefined} className={cn('rounded-control border px-4 py-4', skipped ? 'border-dashed border-control bg-subtle' : 'border-hairline bg-selected-soft')}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={cn('grid size-8 shrink-0 place-items-center rounded-control', skipped ? 'bg-disabled text-disabled-ink' : 'bg-signboard text-white')}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-title text-ink">{title}</h3>
          {question && <p className="text-table text-ink-muted">{question}</p>}
        </div>
      </div>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
        <span className={cn(/\d/.test(count) ? 'font-num text-count tabular-nums text-ink' : 'text-title text-ink', skipped && 'text-ink-muted')}>{count}</span>{' '}
        {unit && <span className="text-body text-ink">{unit}</span>}
      </p>
      {power && <p className="mt-0.5 text-meta font-semibold text-signboard">{power}</p>}
      <div className="mt-3">{children}</div>
    </div>
  );
}

/** A short list of what an engine measures. */
function Points({ items }: { items: readonly string[] }) {
  return (
    <ul className="grid gap-1">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2 text-table text-ink">
          <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-signboard" />
          {item}
        </li>
      ))}
    </ul>
  );
}
