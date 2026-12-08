import { useId, useState } from 'react';
import { ChevronDown, CircleCheck, Info } from 'lucide-react';
import type { StateCode } from '@civic/core';
import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import { populationWords, stateNames } from '@constants/copy';
import { cn } from '@utils/cn';
import { eastPlaces, samePlaces, westPlaces } from './placeGroups';
import { populationLocalWords } from './populationCopy';
import { recommendedPlaces, type PolicyScope } from './policyScope';

// The policy-based recommendation over the Places panel: where the confirmed policy says it applies, one press to
// choose exactly those places at the end of the title line, and the policy's own sentences folded behind a toggle at
// the end of the recommendation, so the map below stays in view on a 1366 × 768 screen. When the policy names no place, one quiet line says every place
// is in scope, and nothing is recommended.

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
  const [showEvidence, setShowEvidence] = useState(false);
  const evidenceId = useId();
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
  const hasEvidence = scope.evidence.length > 0;
  return (
    <Banner
      tone="info"
      title={w.scopeTitle}
      actions={
        <>
          <span role="status" className="inline-flex items-center gap-1.5 text-table font-semibold text-can">
            {applied && <CircleCheck aria-hidden="true" className="size-4 shrink-0" />}
            {applied && w.recommendedSelected}
          </span>
          <Button size="sm" variant={applied ? 'outline' : 'default'} onClick={() => onSelect(recommended)}>{w.selectRecommended}</Button>
        </>
      }
    >
      <p>
        {scope.kind === 'regional' ? w.scopeRegional(scopeLabel(scope.places)) : w.scopeNational}
        {hasEvidence && (
          <button
            type="button"
            aria-expanded={showEvidence}
            aria-controls={evidenceId}
            onClick={() => setShowEvidence(!showEvidence)}
            className="ml-2 inline-flex cursor-pointer items-center gap-0.5 align-baseline text-table font-semibold whitespace-nowrap text-signboard underline-offset-3 hover:underline"
          >
            {showEvidence ? populationLocalWords.evidenceHide(scope.evidence.length) : populationLocalWords.evidenceShow(scope.evidence.length)}
            <ChevronDown aria-hidden="true" className={cn('size-4 shrink-0 self-center transition-transform', showEvidence && 'rotate-180')} />
          </button>
        )}
      </p>
      {hasEvidence && (
        <ul id={evidenceId} hidden={!showEvidence} className="mt-2 grid gap-1.5">
          {scope.evidence.map((item) => (
            <li key={item.clauseId} className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2.5 text-table">
              <span className="rounded-tag bg-clause-tab px-1.5 py-px text-caption font-semibold whitespace-nowrap text-ink">{w.scopeClause(item.clauseId)}</span>
              <q className="min-w-0 font-policy text-policy-compact text-ink">{item.excerpt}</q>
            </li>
          ))}
        </ul>
      )}
    </Banner>
  );
}
