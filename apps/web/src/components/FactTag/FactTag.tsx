import { Circle, CircleDashed, Contrast, type LucideIcon } from 'lucide-react';
import { factSourceWords, type FactSource } from '@constants/copy';

// Where a fact came from: a filled dot for data, a half-filled dot for an assumption, a dashed hollow dot for unknown.
// The words always show, so the tag reads without colour and in greyscale print.

const DOTS: Record<FactSource, { Icon: LucideIcon; className: string }> = {
  data: { Icon: Circle, className: 'fill-current' },
  assumed: { Icon: Contrast, className: '[&>path]:fill-current' },
  unknown: { Icon: CircleDashed, className: '' },
};

interface FactTagProps {
  source: FactSource;
  /** The words beside the dot; the source's own words (factSourceWords) when left out. */
  label?: string;
  className?: string;
}

/** Shows a fact's source as its dot plus its words, such as a half-filled dot and "Assumed for this test". */
export function FactTag({ source, label = factSourceWords[source], className }: FactTagProps) {
  const { Icon, className: dotClass } = DOTS[source];
  return (
    <span className={['inline-flex items-center gap-1 text-caption font-normal whitespace-nowrap text-ink-muted', className].filter(Boolean).join(' ')}>
      <Icon aria-hidden="true" className={['size-3 shrink-0', dotClass].filter(Boolean).join(' ')} />
      {label}
    </span>
  );
}
