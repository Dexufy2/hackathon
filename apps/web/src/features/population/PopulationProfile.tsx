import { useId, useMemo } from 'react';
import { ChevronDown, CircleDashed } from 'lucide-react';
import { EVIDENCE_UNKNOWNS, type StateCode } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { populationWords, profileWords, shellWords, stateNames } from '@constants/copy';
import { buildPopulationProfile, type PopulationProfile as Profile, type ProfileFigure } from './populationProfile';
import type { PlaceFigures } from './populationTypes';

// The population profile beside the map: DOSM's figures for every chosen place added up, the ones that matter most for
// this policy first, the rest behind "View all demographic data", and at the foot the source, reference years and how
// the figures were combined, so an officer can say where each number comes from.

const w = populationWords;

export interface PopulationProfileProps {
  selected: readonly StateCode[];
  figures: PlaceFigures;
  onRetry: () => void;
}

/** Shows the chosen places' profile, or why it can't show yet. */
export function PopulationProfile({ selected, figures, onRetry }: PopulationProfileProps) {
  const headingId = useId();
  const { pack, domains, incomeLimit } = figures;
  const profile = useMemo(
    () => (pack ? buildPopulationProfile({ pack, selected, domains, incomeLimit }) : null),
    [pack, selected, domains, incomeLimit],
  );
  const placesLine = selected.length > 0 ? w.placeList(selected.map((code) => stateNames[code])) : null;

  return (
    <Pane
      aria-labelledby={headingId}
      className="split:sticky split:top-[calc(var(--spacing-topbar)+1.5rem)]"
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">{w.profileHeading}</h2>
          {placesLine && <p className="mt-0.5 text-meta text-ink-muted">{w.profileOf(placesLine)}</p>}
        </>
      }
    >
      <ProfileBody selected={selected} figures={figures} profile={profile} onRetry={onRetry} />
    </Pane>
  );
}

interface ProfileBodyProps extends PopulationProfileProps {
  profile: Profile | null;
}

/** Picks what the body says: a prompt, the loading rows, the failure with Try again, or the profile. */
function ProfileBody({ selected, figures, profile, onRetry }: ProfileBodyProps) {
  if (selected.length === 0) return <EmptyState className="px-0 py-4" title={w.profileEmpty} />;
  if (figures.status === 'loading') {
    return (
      <div className="grid gap-3" role="status">
        <p className="text-body text-ink-muted">{w.loadingFigures}</p>
        <LoadingRows rows={4} />
      </div>
    );
  }
  if (figures.status === 'failed' || !profile) {
    return (
      <EmptyState
        className="px-0 py-4"
        title={w.figuresFailed}
        action={<Button variant="outline" size="sm" onClick={onRetry}>{shellWords.tryAgain}</Button>}
      />
    );
  }
  return <ProfileFigures profile={profile} hasLimit={figures.incomeLimit !== null} />;
}

/** Lists the prioritised figures, the rest behind a disclosure, and the credibility footer. */
function ProfileFigures({ profile, hasLimit }: { profile: Profile; hasLimit: boolean }) {
  const focusLabels = profile.focus.map((domain) => profileWords.domainLabels[domain]);
  const unknowns = hasLimit ? [EVIDENCE_UNKNOWNS.appUse, EVIDENCE_UNKNOWNS.counterDistance] : Object.values(EVIDENCE_UNKNOWNS);
  return (
    <div className="grid gap-5">
      <div>
        <p className="text-meta text-ink-muted">{w.prioritised(focusLabels)}</p>
        <FigureList figures={profile.priority} prominent />
      </div>

      {profile.more.length > 0 && (
        <details className="group rounded-control border border-hairline">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3.5 py-2.5 text-table font-semibold text-signboard [&::-webkit-details-marker]:hidden">
            {w.viewAll}
            <ChevronDown aria-hidden="true" className="size-4 shrink-0 transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid gap-4 border-t border-hairline px-3.5 pt-3 pb-4">
            {profile.more.map((group) => (
              <div key={group.domain}>
                <h3 className="text-meta font-semibold text-ink-muted">{group.label}</h3>
                <FigureList figures={group.figures} />
              </div>
            ))}
          </div>
        </details>
      )}

      <div>
        <h3 className="text-meta font-semibold text-ink-muted">{w.whatWeDontKnow}</h3>
        <ul className="mt-2 grid gap-1.5">
          {unknowns.map((item) => (
            <li key={item} className="flex items-start gap-2 text-table text-ink">
              <CircleDashed aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-ink-muted" />
              {item}
            </li>
          ))}
        </ul>
      </div>

      <ProfileFooter profile={profile} />
    </div>
  );
}

/** Lists figures as label and value rows, the value right-aligned in tabular numerals, with any method note below. */
function FigureList({ figures, prominent = false }: { figures: readonly ProfileFigure[]; prominent?: boolean }) {
  return (
    <dl className="mt-2 divide-y divide-hairline">
      {figures.map((figure) => (
        <div key={figure.key} data-figure={figure.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 py-2.5">
          <dt className={prominent ? 'text-table text-ink' : 'text-table text-ink-muted'}>{figure.label}</dt>
          <dd className={['text-right tabular-nums text-ink', prominent ? 'text-body font-semibold' : 'text-table font-semibold'].join(' ')}>
            {figure.value}
          </dd>
          {(figure.detail || figure.method || figure.year) && (
            <dd className="col-span-2 text-caption text-ink-muted">
              {[figure.detail, figure.method, figure.year ? String(figure.year) : null].filter(Boolean).join(' · ')}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

/** The credibility footer: DOSM as the source, the reference years, how figures were combined, and each catalogue. */
function ProfileFooter({ profile }: { profile: Profile }) {
  const method = profile.national ? w.methodNational : profile.places.length > 1 ? w.methodCombined : w.methodSingle;
  return (
    <footer className="grid gap-2 border-t border-hairline pt-4 text-meta text-ink-muted">
      <p className="font-semibold text-ink">{w.sourceLine}</p>
      {profile.years && <p>{w.referenceYears(profile.years.from, profile.years.to)}</p>}
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold text-signboard [&::-webkit-details-marker]:hidden">
          {w.methodHeading}
          <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <p className="mt-2 text-ink">{method}</p>
        <p className="mt-3 font-semibold text-ink">{w.sourcesHeading}</p>
        <ul className="mt-1 grid gap-1">
          {profile.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">{source.name}</a>
              {` · ${source.year}`}
            </li>
          ))}
        </ul>
      </details>
    </footer>
  );
}
