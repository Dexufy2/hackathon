import { useRef, type RefObject } from 'react';
import { accessWords, incomeBandWords, outcomeWords, words } from '@constants/copy';
import { outcomeTones, statusClassNames } from '@constants/theme';
import type { SituationCell } from '@domain/situation';
import { outcomeIcons } from '@components/OutcomeTag/outcomeIcons';
import { useCellUpdateMotion } from './useCellUpdateMotion';
import { figureClass } from '@utils/figure';

// One Situation Map cell: a button that shows how many citizens were tested in this situation and the worst outcome
// any of them met, as icon plus word. An empty cell says "Not tested yet". The tint sits on its own layer so it can fade.
// The selected cell's 2 px ring is its border plus an ::after layer, so it paints above the tint.

const CELL_CLASS = [
  'relative isolate flex cursor-pointer flex-col items-start justify-between overflow-hidden rounded-control border bg-panel p-3 text-left transition-colors design:p-4',
  'hover:border-control aria-pressed:border-signboard',
  'aria-pressed:after:pointer-events-none aria-pressed:after:absolute aria-pressed:after:inset-0 aria-pressed:after:shadow-[inset_0_0_0_1px_var(--color-signboard)]',
].join(' ');

interface SituationCellButtonProps {
  cell: SituationCell;
  /** The cell's row and column in the map, for moving between cells with the arrow keys. */
  row: number;
  column: number;
  isSelected: boolean;
  onSelect: (cell: SituationCell) => void;
}

/** Shows one cell as a button named like "Under the income line, No app, no counter: 2 citizens, Blocked". */
export function SituationCellButton({ cell, row, column, isSelected, onSelect }: SituationCellButtonProps) {
  const button = useRef<HTMLButtonElement>(null);
  const tint = useRef<HTMLSpanElement>(null);
  const countText = useRef<HTMLSpanElement>(null);
  useCellUpdateMotion({ scope: button, tint, countText, count: cell.count, worst: cell.worst });
  const worst = cell.count > 0 ? cell.worst : null;
  return (
    <button
      ref={button}
      type="button"
      aria-label={cellName(cell, worst)}
      aria-pressed={isSelected}
      data-row={row}
      data-column={column}
      onClick={() => onSelect(cell)}
      className={[CELL_CLASS, worst ? 'border-hairline' : 'border-dashed border-control'].join(' ')}
    >
      {worst ? <TestedCellFace count={cell.count} worst={worst} tint={tint} countText={countText} /> : <EmptyCellFace />}
    </button>
  );
}

/** Shows a tested cell: its tint layer, the count in the number face, and the worst outcome's sign and word. */
function TestedCellFace({ count, worst, tint, countText }: {
  count: number;
  worst: NonNullable<SituationCell['worst']>;
  tint: RefObject<HTMLSpanElement | null>;
  countText: RefObject<HTMLSpanElement | null>;
}) {
  const tone = statusClassNames[outcomeTones[worst]];
  const Icon = outcomeIcons[worst];
  return (
    <>
      <span ref={tint} data-slot="cell-tint" aria-hidden="true" className={['absolute inset-0 -z-10', tone.tint].join(' ')} />
      <span ref={countText} className={[figureClass, 'text-count text-ink'].join(' ')}>{count}</span>
      <span className={['text-meta font-semibold', tone.ink].join(' ')}>
        <Icon aria-hidden="true" className="mr-1 inline-block size-4 align-[-3px]" />
        {outcomeWords[worst]}
      </span>
    </>
  );
}

/** Shows a cell nobody has been tested in yet. */
function EmptyCellFace() {
  return <span className="mt-auto text-meta text-ink-muted">{words.notTestedYet}</span>;
}

/** Names a cell for screen readers and tests, such as "At the line, App works: 1 citizen, Can claim". */
function cellName(cell: SituationCell, worst: SituationCell['worst']): string {
  const place = `${incomeBandWords[cell.income]}, ${accessWords[cell.access]}`;
  if (!worst) return `${place}: ${words.notTestedYet}`;
  const people = `${cell.count} ${cell.count === 1 ? words.citizen : words.citizens}`;
  return `${place}: ${people}, ${outcomeWords[worst]}`;
}
