import type { KeyboardEvent, RefObject } from 'react';
import { cn } from '@utils/cn';
import { delay } from './populationEntrance';
import { DOMAINS, type DomainKey, type DomainSpec, type ShowcasePopulation } from './populationShowcaseModel';

// The data foundation: the 13 OpenDOSM datasets the data pack is built from, grouped into ten domains, laid out as two
// columns of five. The domains are a tab list: pointing at one previews it, choosing one (click, or the arrow keys) keeps
// it. Either way its stream lights up and the band under the list reads its sources and purpose from the data pack. A
// filled dot marks a domain sampled into every profile; a hollow one a domain that only describes the profile's state.

const DATASET_COUNT = new Set(DOMAINS.flatMap((domain) => domain.datasets)).size;
const ROWS = 5;
/** The band has room for two dataset ids; with more, it names the first and counts the rest. */
const ROOM = 2;

const tabId = (key: DomainKey) => `pe-domain-${key}`;
const DOMAIN_PANEL = 'pe-domain-panel';

function RoleDot({ role, strong = false }: { role: DomainSpec['role']; strong?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'size-1.5 shrink-0 rounded-full border',
        strong ? 'border-signboard' : 'border-signboard/55',
        role === 'sampled' && (strong ? 'bg-signboard' : 'bg-signboard/55'),
      )}
    />
  );
}

/** 13, OpenDOSM, Official datasets, and the key to the dots. */
export function FoundationHeader() {
  return (
    <div className="pe-rise flex flex-wrap items-end justify-between gap-x-6 gap-y-1" style={delay(120)}>
      <div className="flex items-end gap-[clamp(0.75rem,1.4vw,1.25rem)]">
        <p aria-hidden="true" className="pe-figure text-[clamp(3rem,min(4.4vw,7.6vh),4.25rem)] text-signboard">{DATASET_COUNT}</p>
        <h3 className="pb-px">
          <span className="block text-title text-ink">OpenDOSM</span>{' '}
          <span className="block text-caption text-ink-muted"><span className="sr-only">{DATASET_COUNT}</span>{' '}Official datasets</span>
        </h3>
      </div>
      <p className="flex items-center gap-3 pb-px text-caption whitespace-nowrap text-ink-muted">
        <span className="inline-flex items-center gap-1.5"><RoleDot role="sampled" />Sampled</span>
        <span className="inline-flex items-center gap-1.5"><RoleDot role="context" />State context</span>
      </p>
    </div>
  );
}

interface DomainListProps {
  selected: DomainKey;
  shown: DomainKey | null;
  onSelect: (key: DomainKey) => void;
  onPreview: (key: DomainKey | null) => void;
  /** Each tab's button, in DOMAINS order, so the streams can start beside its row. */
  tabs: RefObject<(HTMLButtonElement | null)[]>;
}

export function DomainList({ selected, shown, onSelect, onPreview, tabs }: DomainListProps) {
  const step = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = DOMAINS.length - 1;
    // Up and down run through each column in turn; left and right cross to the same row of the other column.
    const across = index < ROWS ? index + ROWS : index - ROWS;
    const keys: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, ArrowRight: across, ArrowLeft: across, Home: 0, End: last };
    const next = keys[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const wrapped = (next + last + 1) % (last + 1);
    onSelect(DOMAINS[wrapped]!.key);
    tabs.current[wrapped]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label="Data domains"
      onMouseLeave={() => onPreview(null)}
      className="grid grid-flow-col grid-cols-2 grid-rows-5 gap-x-[clamp(0.375rem,0.7vw,0.5rem)] gap-y-(--pe-gap)"
    >
      {DOMAINS.map((domain, index) => {
        const isSelected = domain.key === selected;
        const isShown = domain.key === shown;
        return (
          <button
            key={domain.key}
            ref={(element) => { tabs.current[index] = element; }}
            id={tabId(domain.key)}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={DOMAIN_PANEL}
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onSelect(domain.key)}
            onKeyDown={(event) => step(event, index)}
            onMouseEnter={() => onPreview(domain.key)}
            style={delay(180 + (index % ROWS) * 40 + Math.floor(index / ROWS) * 60)}
            className={cn(
              'pe-fade flex h-(--pe-pill) min-w-0 cursor-pointer items-center gap-2 rounded-tag border px-2.5 text-left text-caption text-signboard transition-[background-color,border-color,box-shadow] duration-150',
              isSelected
                ? 'border-signboard bg-panel font-semibold shadow-[inset_0_0_0_1px_var(--color-signboard)]'
                : isShown ? 'border-signboard/45 bg-panel' : 'border-hairline bg-selected-soft hover:bg-panel',
            )}
          >
            <RoleDot role={domain.role} strong={isSelected || isShown} />
            <span className="truncate">{domain.label}</span>
            <span className="sr-only">, {domain.role === 'sampled' ? 'sampled into every profile' : 'state context'}</span>
          </button>
        );
      })}
    </div>
  );
}

const number = (value: number) => value.toLocaleString('en-MY');

/** Where the domain shows in the blue panel, short for the eye and in full for a screen reader. */
function lookFor(domain: DomainSpec, population: ShowcasePopulation | null | undefined): { short: string; full: string } {
  if (domain.role === 'context') return { short: 'State context only', full: 'It describes each profile’s state, not the household.' };
  if (domain.guide === 'percentile') return { short: 'Rings: income quintiles →', full: 'In the population, rings mark income quintiles, lowest at the centre.' };
  if (domain.guide === 'states') return { short: 'Sectors: 16 states →', full: 'In the population, each state has a sector sized by its profiles.' };
  if (!domain.highlight || !population) return { short: 'Lit in the population →', full: 'Lit in the population.' };
  const count = number(population.totals[domain.highlight]);
  const words = { poverty: ['in poverty', 'in poverty'], senior: ['aged 60+', 'aged 60 or over'], unemployed: ['unemployed', 'unemployed'], offline: ['offline', 'without internet at home'] }[domain.highlight];
  return { short: `${count} ${words[0]} →`, full: `${count} profiles ${words[1]} are lit in the population.` };
}

/** A note the band shows while a statistical method is pointed at, in place of the domain. */
export interface MethodNote {
  title: string;
  figure: string;
  body: string;
  source: string;
}

export function DomainDetail({ domain, population, note }: { domain: DomainSpec; population: ShowcasePopulation | null | undefined; note: MethodNote | null }) {
  const years = new Map(population?.datasets.map((dataset) => [dataset.id, dataset.year]));
  const found = domain.datasets.map((id) => years.get(id));
  // One year after the list when every dataset shares it, otherwise a year after each.
  const shared = found.every((year) => year !== undefined && year === found[0]) ? found[0] : undefined;
  const look = lookFor(domain, population);
  const named = domain.datasets.length > ROOM ? 1 : domain.datasets.length;
  return (
    <div
      id={DOMAIN_PANEL}
      role="tabpanel"
      aria-labelledby={tabId(domain.key)}
      className="pe-fade h-full min-w-0 border-l-2 border-signboard pl-3"
      style={delay(420)}
    >
      {note ? (
        <div aria-hidden="true">
          <p className="flex items-baseline justify-between gap-3 text-caption">
            <span className="truncate font-semibold text-ink">{note.title}</span>
            <span className="font-semibold whitespace-nowrap text-signboard">{note.figure}</span>
          </p>
          <p className="truncate text-caption text-ink-muted" title={note.body}>{note.body}</p>
          <p className="truncate font-num text-caption text-signboard">{note.source}</p>
        </div>
      ) : (
        <>
          <p className="flex items-baseline justify-between gap-3 text-caption">
            <span className="truncate"><span className="font-semibold text-ink">{domain.label}</span><span className="text-ink-muted"> · {domain.role === 'sampled' ? 'Sampled' : 'State context'}</span></span>
            <span className="font-semibold whitespace-nowrap text-signboard"><span aria-hidden="true">{look.short}</span><span className="sr-only">{look.full}</span></span>
          </p>
          <p className="truncate text-caption text-ink-muted" title={domain.purpose}>{domain.purpose}</p>
          {/* Every id is in the title and read out, including any the band counts rather than names. */}
          <p className="truncate font-num text-caption text-signboard" title={domain.datasets.join(', ')}>
            {domain.datasets.slice(0, named).map((id, index) => (
              <span key={id}>
                {index > 0 && <span className="text-ink-muted"> · </span>}
                {id}{shared === undefined && found[index] !== undefined && <span className="text-ink-muted"> {found[index]}</span>}
              </span>
            ))}
            {domain.datasets.length > named && (
              <span className="text-ink-muted">
                <span aria-hidden="true"> +{domain.datasets.length - named} more</span>
                <span className="sr-only">, {domain.datasets.slice(named).join(', ')}</span>
              </span>
            )}
            {shared !== undefined && <span className="text-ink-muted"> ({shared})</span>}
          </p>
        </>
      )}
    </div>
  );
}
