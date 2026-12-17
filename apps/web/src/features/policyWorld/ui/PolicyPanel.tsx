import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { WarningDiamond } from '@components/Banner/WarningDiamond';
import { CanClaimSign } from '@components/OutcomeTag/OutcomeSigns';
import { cn } from '@utils/cn';
import type { PolicyVersion, WorldData } from '../types';
import { formatRinggit } from './citizenFacts';
import { formatCount } from './hudText';
import { impactCounts } from './impact';
import type { HudTranslate } from './storyAdapter';
import { KeyCap } from './WorldTags';
import type { Lang } from '../types';

// The HUD's main control: which policy the whole town is living under, and what the switch changes.
// A two-way switch in Signboard blue (T flips it from anywhere), then the live counter "Helped X → Y · Newly blocked Z".
// The number for the version on show sits on the Can claim tint, so the officer sees which side of the arrow the town
// is on. With no amendment the Amended side is disabled and a plain hint replaces the counter.

const VERSIONS: PolicyVersion[] = ['original', 'amended'];

interface PolicyPanelProps {
  world: WorldData;
  version: PolicyVersion;
  lang: Lang;
  t: HudTranslate;
  onVersionChange(version: PolicyVersion): void;
  className?: string;
}

/** The policy switch and the live counter, in one floating panel. */
export function PolicyPanel({ world, version, lang, t, onVersionChange, className }: PolicyPanelProps) {
  const labelId = 'policy-world-toggle-label';
  const buttons = useRef<Record<PolicyVersion, HTMLButtonElement | null>>({ original: null, amended: null });
  const canSwitch = world.hasAmendment;
  const versionName = (v: PolicyVersion) => t(v === 'original' ? 'toggle.original' : 'toggle.amended');

  /** Arrow keys move between the two sides, as in any radio group. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!canSwitch || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const next = version === 'original' ? 'amended' : 'original';
    onVersionChange(next);
    buttons.current[next]?.focus();
  };

  return (
    <section
      aria-labelledby={labelId}
      className={cn('pointer-events-auto rounded-panel border border-hairline bg-panel p-4 text-ink shadow-overlay', className)}
    >
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h2 id={labelId} className="text-meta font-semibold text-ink-muted">{t('toggle.label')}</h2>
        {canSwitch && (
          <p className="flex items-center gap-1.5 text-caption text-ink-muted">
            <KeyCap>T</KeyCap>
            <span>{t('toggle.key')}</span>
          </p>
        )}
      </div>

      <div
        role="radiogroup"
        aria-labelledby={labelId}
        onKeyDown={onKeyDown}
        className="relative grid min-h-11 grid-cols-2 rounded-control border border-control bg-panel p-0.5"
      >
        <span
          aria-hidden="true"
          data-testid="policy-toggle-thumb"
          className={cn(
            'absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-[4px] bg-signboard transition-transform duration-200 ease-out',
            version === 'amended' && 'translate-x-full',
          )}
        />
        {VERSIONS.map((v) => {
          const checked = v === version;
          const disabled = v === 'amended' && !canSwitch;
          return (
            <button
              key={v}
              ref={(node) => { buttons.current[v] = node; }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-disabled={disabled || undefined}
              tabIndex={checked ? 0 : -1}
              onClick={() => { if (!disabled) onVersionChange(v); }}
              className={cn(
                'relative z-10 flex items-center justify-center gap-1.5 rounded-[4px] px-1.5 py-1.5 text-table font-semibold transition-colors duration-200',
                checked ? 'text-white' : 'text-ink hover:bg-panel-hover',
                disabled && 'cursor-not-allowed text-disabled-ink hover:bg-transparent',
              )}
            >
              <VersionDot checked={checked} />
              {versionName(v)}
            </button>
          );
        })}
      </div>

      {canSwitch ? (
        <ImpactCounter world={world} version={version} lang={lang} t={t} />
      ) : (
        <p className="mt-3 text-meta text-ink-muted">{t('toggle.noAmendment')}</p>
      )}

      <p className="sr-only" aria-live="polite">{`${t('toggle.label')}: ${versionName(version)}`}</p>
    </section>
  );
}

/** A filled dot on the side that is on, an open ring on the other: the switch reads without colour. */
function VersionDot({ checked }: { checked: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 shrink-0">
      <circle cx="6" cy="6" r="4.5" fill={checked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

interface ImpactCounterProps {
  world: WorldData;
  version: PolicyVersion;
  lang: Lang;
  t: HudTranslate;
}

/** "Can claim: X of N → Y of N", unlocked aid if known, and newly blocked status. */
export function ImpactCounter({ world, version, lang, t }: ImpactCounterProps) {
  const counts = impactCounts(world);
  const totalCitizens =
    world.totals.original.eligible +
    world.totals.original.blocked +
    world.totals.original.unclear +
    world.totals.original.notCovered || world.citizens.length;

  const unlockedRm = world.citizens.reduce((sum, citizen) => {
    if (citizen.change !== 'newly_helped') return sum;
    const amount = citizen.journey.amended.benefitRm;
    return typeof amount === 'number' && Number.isFinite(amount) && amount > 0 ? sum + amount : sum;
  }, 0);

  const number = (value: number, live: boolean, label: string) => (
    <span
      data-live={live || undefined}
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-1 rounded-tag px-1.5 py-0.5 tabular-nums transition-colors duration-200',
        live ? 'bg-[#0B4F9C] text-white' : 'text-ink',
      )}
    >
      {formatCount(value, lang)}{' '}
      <span className={cn('text-caption font-normal', live ? 'text-white/85' : 'text-ink-muted')}>
        {lang === 'ms' ? `drpd ${formatCount(totalCitizens, lang)}` : `of ${formatCount(totalCitizens, lang)}`}
      </span>
    </span>
  );

  const fromNode = number(counts.helpedOriginal, version === 'original', `${t('toggle.original')}: ${formatCount(counts.helpedOriginal, lang)}`);
  const toNode = number(counts.helpedAmended, version === 'amended', `${t('toggle.amended')}: ${formatCount(counts.helpedAmended, lang)}`);

  return (
    <div data-testid="impact-counter" className="mt-3 flex flex-col gap-1.5 text-body font-semibold">
      <p className="flex flex-wrap items-center gap-1.5 text-ink">
        <CanClaimSign aria-hidden="true" className="size-4 shrink-0 text-can" />
        <span>{lang === 'ms' ? 'Boleh menuntut:' : 'Can claim:'} </span>
        {fromNode}
        <span aria-hidden="true" className="text-ink-muted"> → </span>
        {toNode}
      </p>
      {unlockedRm > 0 && (
        <p className="pl-5.5 text-meta font-semibold text-can tabular-nums">
          +{formatRinggit(unlockedRm, lang)} {lang === 'ms' ? 'dibuka' : 'unlocked'}
        </p>
      )}
      {counts.newlyBlocked === 0 ? (
        <p className="flex items-center gap-1.5 text-meta font-semibold text-can">
          <CanClaimSign aria-hidden="true" className="size-4 shrink-0" />
          <span>{lang === 'ms' ? 'Tiada yang baru tersekat' : 'No one newly blocked'}</span>
        </p>
      ) : (
        <p className="flex items-center gap-1.5 text-meta font-semibold text-blocked">
          <WarningDiamond aria-hidden="true" className="size-4 shrink-0" />
          <span>
            {fillNodes(t('counter.newlyBlocked'), {
              count: <span className="tabular-nums">{formatCount(counts.newlyBlocked, lang)}</span>,
            })}
          </span>
        </p>
      )}
    </div>
  );
}

/** Fills {name} placeholders in a template with elements, so a number inside a translated sentence can be styled. */
function fillNodes(template: string, nodes: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, index) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return name && name in nodes ? <span key={index}>{nodes[name]}</span> : part;
  });
}
