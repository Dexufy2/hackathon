import type { ReactNode } from 'react';
import { BadgeCheck, ChartColumn, Landmark, Lightbulb, UserRound, type LucideIcon } from 'lucide-react';
import type { Outcome } from '@civic/core';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';
import { outcomeTones, statusClassNames } from '@constants/theme';
import { cn } from '@utils/cn';
import { figureClass, figureTextClass } from '@utils/figure';
import { OUTCOME_ORDER, evidenceWords, formatPct, outcomeDefinitions, type EvidenceKind } from './testRunCopy';

// Small shared pieces of the Step 3 screens: the evidence label every figure carries (Part D), the outcome sign and
// word, the flat distribution bar, a sub-section heading and a definition list. Each keeps the Signboard tokens. In the
// bar, Unclear is hatched: its slate is close to Not covered's grey, so the hatching tells them apart without colour,
// echoing the dashed border Unclear wears everywhere else.

const EVIDENCE_ICONS: Record<EvidenceKind, LucideIcon> = {
  official: Landmark,
  modelled: ChartColumn,
  simulated: UserRound,
  potential: Lightbulb,
  reviewed: BadgeCheck,
};

/** Names the kind of evidence a figure is, with its own outline icon, and its meaning as a tooltip. */
export function EvidenceLabel({ kind, className }: { kind: EvidenceKind; className?: string }) {
  const Icon = EVIDENCE_ICONS[kind];
  const { label, meaning } = evidenceWords[kind];
  return (
    <span
      title={meaning}
      data-evidence={kind}
      className={cn('inline-flex h-6 items-center gap-1.5 rounded-tag border border-hairline bg-subtle px-2 text-caption font-semibold whitespace-nowrap text-ink-muted', className)}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {label}
    </span>
  );
}

/** An outcome's sign and its Step 3 word, in its tone. */
export function OutcomeWord({ outcome, className }: { outcome: Outcome; className?: string }) {
  const Icon = outcomeIcons[outcome];
  const tone = statusClassNames[outcomeTones[outcome]];
  return (
    <span className={cn('inline-flex items-center gap-1.5 font-semibold', tone.ink, className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {outcomeDefinitions[outcome].label}
    </span>
  );
}

const BAR_FILL: Record<Outcome, string> = {
  route_open: 'bg-can',
  blocked: 'bg-blocked',
  excluded: 'bg-not-covered',
  unknown: 'bg-[repeating-linear-gradient(135deg,var(--color-unknown)_0_3px,var(--color-unknown-tint)_3px_5px)]',
};

/** A flat stacked bar of outcome shares, directly labelled underneath; the bar itself is hidden from screen readers
 * because the labels carry every figure. Compact, under tiles that already show each figure, it is the bar alone. */
export function DistributionBar({ shares, label, compact = false, values = {} }: {
  shares: Record<Outcome, number>;
  label: string;
  compact?: boolean;
  /** Words shown in place of a share, such as "up to 15.0%" for an upper bound. */
  values?: Partial<Record<Outcome, string>>;
}) {
  const total = OUTCOME_ORDER.reduce((sum, outcome) => sum + shares[outcome], 0);
  return (
    <figure className="grid gap-2">
      <figcaption className={compact ? 'sr-only' : 'text-meta font-semibold text-ink-muted'}>{label}</figcaption>
      <div aria-hidden="true" className="flex h-3 w-full overflow-hidden rounded-tag bg-disabled">
        {total > 0 && OUTCOME_ORDER.map((outcome) => (
          shares[outcome] > 0
            ? <span key={outcome} className={cn('h-full', BAR_FILL[outcome])} style={{ width: `${(shares[outcome] / total) * 100}%` }} />
            : null
        ))}
      </div>
      <ul className={cn('flex flex-wrap gap-x-5 gap-y-1 text-meta text-ink', compact && 'sr-only')}>
        {OUTCOME_ORDER.map((outcome) => (
          <li key={outcome} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={cn('size-2.5 rounded-[2px]', BAR_FILL[outcome])} />
            {outcomeDefinitions[outcome].label}
            <span className={cn(figureTextClass, 'text-ink-muted')}>{values[outcome] ?? formatPct(total > 0 ? (shares[outcome] / total) * 100 : 0)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** A sub-section of a Step 3 panel: an h3 with optional trailing content (labels, actions) and its body. */
export function Section({ title, aside, children, className, id }: { title: string; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={id} className={cn('grid gap-3', className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h3 id={id} className="text-title text-ink">{title}</h3>
        {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** A two-column list of terms and values that stacks on narrow screens. */
export function Facts({ items, className }: { items: { term: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid gap-x-6 divide-y divide-hairline/70 sm:grid-cols-[minmax(10rem,14rem)_minmax(0,1fr)] sm:divide-y-0', className)}>
      {items.map(({ term, value }) => (
        <div key={term} className="grid gap-0.5 py-2 first:pt-0 sm:col-span-2 sm:grid-cols-subgrid sm:border-t sm:border-hairline/70 sm:py-2.5 sm:first:border-t-0 sm:first:pt-0">
          <dt className="text-meta text-ink-muted">{term}</dt>
          <dd className="min-w-0 text-table text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One figure in a strip: its value as a figure, then its label. */
export function Figure({ value, label, note, tone }: { value: string; label: string; note?: ReactNode; tone?: string }) {
  return (
    <div className="grid min-w-0 content-start gap-1 px-4 py-4 sm:px-5">
      <dt className="order-2 text-meta text-ink-muted">{label}</dt>
      <dd className={cn(figureClass, 'order-1 text-count text-ink', tone)}>{value}</dd>
      {note && <dd className="order-3 text-meta text-ink-muted">{note}</dd>}
    </div>
  );
}
