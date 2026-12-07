import { useId, type ReactNode } from 'react';
import { CircleDashed } from 'lucide-react';
import type { StateCode, StateIndicator } from '@civic/core';
import { EmptyState } from '@components/EmptyState/EmptyState';
import { FactTag } from '@components/FactTag/FactTag';
import { LoadingRows } from '@components/LoadingRows/LoadingRows';
import { Pane } from '@components/Pane/Pane';
import { Button } from '@components/ui/button';
import { factValueWords, populationWords, shellWords, stateNames } from '@constants/copy';
import type { IncomeLimit } from '@domain/population';
import { figureSource, type FigureKind } from './placeEvidence';
import type { PlaceEvidence, PlaceFigures } from './populationTypes';

// The evidence panel: the official DOSM figures for the place in focus. Sticky beside the place picker on desktop so
// figures stay visible while exploring states. Ends with what the figures can't tell.

const w = populationWords;

export interface EvidencePanelProps {
  /** The place in focus: the tile last hovered, keyboard-focused or clicked, else the first one chosen. */
  place: StateCode | null;
  figures: PlaceFigures;
  onRetry: () => void;
}

/** Shows the official figures for the place in focus, or why they can't show yet. */
export function EvidencePanel({ place, figures, onRetry }: EvidencePanelProps) {
  const headingId = useId();
  const evidence = place ? figures.byPlace[place] : undefined;
  return (
    <Pane
      aria-labelledby={headingId}
      className="split:sticky split:top-[calc(var(--spacing-topbar)+1.5rem)]"
      header={
        <>
          <h2 id={headingId} className="text-title text-ink">{place ? `${stateNames[place]} (${place})` : w.officialFigures}</h2>
          {place && <p className="mt-0.5 text-meta text-ink-muted">{w.officialFigures}</p>}
        </>
      }
    >
      <EvidenceBody place={place} evidence={evidence} figures={figures} onRetry={onRetry} />
    </Pane>
  );
}

interface EvidenceBodyProps extends EvidencePanelProps {
  evidence: PlaceEvidence | undefined;
}

/** Picks what the panel body says: a prompt, the loading rows, the failure with Try again, or the figures. */
function EvidenceBody({ place, evidence, figures, onRetry }: EvidenceBodyProps) {
  if (!place) return <EmptyState className="px-0 py-4" title={w.pointAtPlace} />;
  const name = stateNames[place];
  if (figures.status === 'loading') {
    return (
      <div className="grid gap-3">
        <p className="text-body text-ink-muted">{w.loadingFigures(name)}</p>
        <LoadingRows rows={4} />
      </div>
    );
  }
  if (figures.status === 'failed' || !evidence) {
    return (
      <EmptyState
        className="px-0 py-4"
        title={w.figuresFailed(name)}
        action={<Button variant="outline" size="sm" onClick={onRetry}>{shellWords.tryAgain}</Button>}
      />
    );
  }
  return <Figures evidence={evidence} incomeLimit={figures.incomeLimit} />;
}

/** Lists the place's households, its share under the income line, its internet access, matched indicators, and unknowns. */
function Figures({ evidence, incomeLimit }: { evidence: PlaceEvidence; incomeLimit: IncomeLimit | null }) {
  const { households, shareBelow, householdsBelow, internetAccessPct, sources } = evidence;
  const additionalIndicators = (evidence.indicators ?? []).filter(
    (indicator) => indicator.domain !== 'digital' && indicator.key !== 'internetAccessPct',
  );
  return (
    <div>
      <dl className="divide-y divide-hairline">
        <Figure label={w.households} kind="households" sources={sources} year={households?.year ?? null}>
          {households ? w.householdCount(households.count) : null}
        </Figure>
        {incomeLimit && (
          <Figure
            label={w.incomeLabel}
            kind="income"
            sources={sources}
            year={evidence.incomeYear}
            detail={shareBelow ? w.shareRange(shareBelow.lowerPct, shareBelow.upperPct, householdsBelow) : undefined}
          >
            {shareBelow ? w.incomeShare(tenthsOf(shareBelow.lowerPct, shareBelow.upperPct), limitText(incomeLimit)) : null}
          </Figure>
        )}
        <Figure label={w.internetAccess} kind="internet" sources={sources} year={internetAccessPct?.year ?? null}>
          {internetAccessPct ? w.internetShare(internetAccessPct.value) : null}
        </Figure>
      </dl>
      {additionalIndicators.length > 0 && <PolicyIndicators items={additionalIndicators} />}
      <Unknowns items={evidence.unknowns} />
    </div>
  );
}

interface FigureProps {
  label: string;
  kind: FigureKind;
  sources: readonly string[];
  year: number | null;
  /** The figure in words; null when the data pack has none. */
  children: ReactNode;
  /** A second line under the figure, such as the estimate's range. */
  detail?: string;
}

/** Shows one figure: its label, the value with its From data tag, then its year and source. */
function Figure({ label, kind, sources, year, children, detail }: FigureProps) {
  const source = figureSource(sources, kind);
  const shownYear = year ?? source?.year ?? null;
  return (
    <div className="py-3.5 first:pt-0">
      <dt className="text-meta font-semibold text-ink-muted">{label}</dt>
      {children === null ? (
        <dd className="mt-1 text-body text-ink-muted">{w.noFigure}</dd>
      ) : (
        <>
          <dd className="mt-1 flex items-start justify-between gap-3">
            <span className="text-body font-semibold tabular-nums text-ink">{children}</span>
            <FactTag source="data" className="mt-0.5" />
          </dd>
          {detail && <dd className="mt-1 text-table text-ink">{detail}</dd>}
          {(shownYear !== null || source) && (
            <dd className="mt-1.5 text-meta text-ink-muted">
              {shownYear}
              {shownYear !== null && source && ' · '}
              {source && <SourceName name={source.name} url={source.url} />}
            </dd>
          )}
        </>
      )}
    </div>
  );
}

/** Names a figure's source, as a link to DOSM's catalogue page when the data pack gives its address. */
function SourceName({ name, url }: { name: string; url: string | null }) {
  if (!url) return <>{name}</>;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {name}
    </a>
  );
}

/** Shows policy-matched state indicators from OpenDOSM in a compact two-column metric grid, each tagged From data. */
function PolicyIndicators({ items }: { items: readonly StateIndicator[] }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="border-t border-hairline py-4">
      <h3 id={headingId} className="text-table font-semibold text-ink">{w.policyIndicators}</h3>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {items.map((indicator) => {
          const url = indicator.source.startsWith('https://') ? indicator.source : null;
          return (
            <div key={indicator.key} className="min-w-0 border-b border-hairline/60 pb-2.5">
              <dt className="text-caption leading-snug text-ink-muted">{indicator.label}</dt>
              <dd className="mt-0.5 flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-num text-table font-semibold tabular-nums text-ink">{indicator.formattedValue}</span>
                <FactTag source="data" />
              </dd>
              <dd className="mt-0.5 truncate text-caption text-ink-muted">
                {indicator.year}
                {' · '}
                <SourceName name={w.indicatorSourceName(indicator.source)} url={url} />
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/** Lists what the figures can't tell, each with the dashed Unknown dot. */
function Unknowns({ items }: { items: readonly string[] }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="mt-1 border-t border-hairline pt-4">
      <h3 id={headingId} className="text-table font-semibold text-ink">{w.whatWeDontKnow}</h3>
      <ul className="mt-2.5 grid gap-2">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2 text-table text-ink-muted">
            <CircleDashed aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-ink-muted" />
            <span className="text-ink">{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Rounds the middle of a share range to tenths, as in 41% to 42% → 4 (in 10). */
function tenthsOf(lowerPct: number, upperPct: number): number {
  return Math.round((lowerPct + upperPct) / 2 / 10);
}

/** Words the policy's income line, as in "under RM4,670" or "RM4,670 or less". */
function limitText(limit: IncomeLimit): string {
  return w.incomeLimit(`${factValueWords.ringgit}${limit.value.toLocaleString('en-GB')}`, limit.op);
}
