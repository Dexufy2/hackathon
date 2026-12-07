import { Clock, House, RefreshCw, Users, type LucideIcon } from 'lucide-react';
import { populationWords } from '@constants/copy';
import type { LaunchFacts } from './populationTypes';

// What "Start testing" will do, said once above it before the officer commits: who is simulated and how, the
// household estimate (public data only, as the API runs it), the rounds, and an honest note on time and cost. It
// claims nothing the app doesn't know: no invented duration or price, only that the cost shows as it goes.

const w = populationWords;

interface Line { Icon: LucideIcon; text: string }

/** Lists what the run will do for the chosen population, in the order it happens. */
function linesOf(facts: LaunchFacts): Line[] {
  if (facts.mode === 'public') {
    const places = w.placeList(facts.places);
    return [
      { Icon: Users, text: w.summaryCitizensPublic(places) },
      { Icon: House, text: w.summaryHouseholds(places) },
      { Icon: RefreshCw, text: w.summaryRounds },
    ];
  }
  return [
    { Icon: Users, text: w.summaryCitizensOwn(facts.rows) },
    { Icon: House, text: w.summaryNoHouseholds },
    { Icon: RefreshCw, text: w.summaryRounds },
  ];
}

/** Shows the pre-launch summary as one calm block spanning the action bar, above Start testing. */
export function LaunchSummary({ facts, id }: { facts: LaunchFacts; id?: string }) {
  return (
    <div id={id} className="order-first basis-full rounded-control border border-hairline bg-panel px-4 py-3.5">
      <p className="text-body font-semibold text-ink">{w.summaryTitle}</p>
      <ul className="mt-2 grid gap-1.5">
        {linesOf(facts).map(({ Icon, text }) => (
          <li key={text} className="flex items-start gap-2.5 text-table text-ink">
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-signboard" />
            <span className="min-w-0">{text}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 flex items-start gap-2.5 border-t border-hairline pt-2.5 text-meta text-ink-muted">
        <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span className="min-w-0">{w.summaryTime}</span>
      </p>
    </div>
  );
}
