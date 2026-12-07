import { CircleCheck, Info } from 'lucide-react';
import type { StateCode } from '@civic/core';
import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import { populationWords, stateNames } from '@constants/copy';
import { eastPlaces, samePlaces, westPlaces } from './placeGroups';
import { recommendedPlaces, type PolicyScope } from './policyScope';

// The policy-based recommendation over the Places panel: where the confirmed policy says it applies, the sentences
// that say so, and one press to choose exactly those places. When the policy names no place, one quiet line says
// every place is in scope, and nothing is recommended.

const w = populationWords;

export interface PolicyScopeBannerProps {
  scope: PolicyScope | null;
  selected: readonly StateCode[];
  onSelect: (places: StateCode[]) => void;
}

/** Names a regional scope's places in the words people use for them. */
function scopeLabel(places: readonly StateCode[]): string {
  const kind = samePlaces(places, westPlaces) ? 'west' : samePlaces(places, eastPlaces) ? 'east' : 'other';
  return w.scopePlaces(kind, places.map((code) => stateNames[code]));
}

/** Shows the recommendation with its evidence and Select recommended regions, or the quiet no-limit line. */
export function PolicyScopeBanner({ scope, selected, onSelect }: PolicyScopeBannerProps) {
  if (!scope) {
    return (
      <p className="flex items-start gap-2 text-table text-ink-muted">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {w.scopeNone}
      </p>
    );
  }
  const recommended = recommendedPlaces(scope);
  const applied = samePlaces(selected, recommended);
  return (
    <Banner
      tone="info"
      title={w.scopeTitle}
    >
      <p>{scope.kind === 'regional' ? w.scopeRegional(scopeLabel(scope.places)) : w.scopeNational}</p>
      {scope.evidence.length > 0 && (
        <div className="mt-2.5">
          <p className="text-meta font-semibold text-ink-muted">{w.scopeEvidenceLabel}</p>
          <ul className="mt-1.5 grid gap-1.5">
            {scope.evidence.map((item) => (
              <li key={item.clauseId} className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2.5 text-table">
                <span className="rounded-tag bg-clause-tab px-1.5 py-px text-caption font-semibold whitespace-nowrap text-ink">{w.scopeClause(item.clauseId)}</span>
                <q className="min-w-0 font-policy text-policy-compact text-ink">{item.excerpt}</q>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button size="sm" variant={applied ? 'outline' : 'default'} onClick={() => onSelect(recommended)}>{w.selectRecommended}</Button>
        <span role="status" className="inline-flex items-center gap-1.5 text-table font-semibold text-can">
          {applied && <CircleCheck aria-hidden="true" className="size-4 shrink-0" />}
          {applied && w.recommendedSelected}
        </span>
      </div>
    </Banner>
  );
}
