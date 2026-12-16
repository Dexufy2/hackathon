import type { Citizen, ChangeDecision, Result, RetestResult } from '@civic/core';
import { Banner } from '@components/Banner/Banner';
import { lostClaimTitle } from './revisionsCopy';
import { SideEffectItem } from './SideEffectItem';
import { changedAway } from './transitionRows';

// The warning that comes first on Retest whenever the change took the claim away from someone who had it: a side effect
// of the change, or an intended change of who qualifies. Its title names the test citizens (three, then how many
// others), so the alert a screen reader hears says who; each one is then listed with before → after and the officer's
// two choices. They are test citizens, never "households": the households are the modelled estimate above.

export type DecideHandler = (citizenId: string, decision: ChangeDecision['decision']) => Promise<Result<unknown>>;

interface SideEffectBannerProps {
  result: RetestResult;
  citizens: Citizen[];
  /** Records "This is intended" (approve) or "Fix this in the next version" (reject); left out, the banner only lists them. */
  onDecide?: DecideHandler;
  className?: string;
}

/** Warns about every citizen the change moved away from Can claim, with their before → after and the two choices. */
export function SideEffectBanner({ result, citizens, onDecide, className }: SideEffectBannerProps) {
  const moved = changedAway(result);
  if (moved.length === 0) return null;
  const byId = new Map(citizens.map((citizen) => [citizen.id, citizen]));
  const names = moved.map((transition) => byId.get(transition.citizenId)?.name ?? transition.citizenId);
  const title = lostClaimTitle(names);

  return (
    <Banner tone="warning" title={title} className={className}>
      <ul className="mt-2 grid gap-3">
        {moved.map((transition) => (
          <SideEffectItem
            key={transition.citizenId}
            transition={transition}
            citizen={byId.get(transition.citizenId)}
            decision={result.decisions?.find((decision) => decision.citizenId === transition.citizenId)}
            nextVersion={result.toVersion + 1}
            onDecide={onDecide}
          />
        ))}
      </ul>
    </Banner>
  );
}
