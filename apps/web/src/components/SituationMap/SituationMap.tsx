import { Fragment, useRef, type KeyboardEvent } from 'react';
import { accessWords, incomeBandWords, words } from '@constants/copy';
import type { AccessLevel, IncomeLevel, SituationCell, SituationKey } from '@domain/situation';
import { SituationCellButton } from './SituationCellButton';

// The Situation Map: income (under, at, over the line) down the side, access (app, counter only, neither, unknown)
// across the top, 12 cells in all. Every cell is a button; Tab reaches each one, and the arrow keys move between them.
// Sizes follow the Test screen: 160 px row headers and 140 x 128 cells at 1440, 136 px and 128 x 104 at 1280.
// A cell never narrows below 112 px, so its words always fit; the map needs at least 616 px of width.

const INCOME_ROWS: IncomeLevel[] = ['below', 'at', 'above'];
const ACCESS_COLUMNS: AccessLevel[] = ['app', 'counter_only', 'none', 'unknown'];

const GRID_CLASS = [
  'grid min-w-[600px] gap-2.5 sm:gap-3',
  'grid-cols-[minmax(128px,176px)_repeat(4,minmax(112px,1fr))] grid-rows-[auto_repeat(3,minmax(108px,auto))]',
  'design:grid-rows-[auto_repeat(3,minmax(124px,auto))]',
].join(' ');

// How each arrow key moves between cells, as [row, column] steps.
const ARROW_STEPS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

interface SituationMapProps {
  /** The cells as the API sends them. A missing cell, or one with no citizens, shows "Not tested yet". */
  cells: SituationCell[];
  onSelect: (cell: SituationCell) => void;
  selected?: SituationKey;
  className?: string;
}

/** Shows the 3 x 4 Situation Map with plain-word headers; choosing a cell hands it to onSelect. */
export function SituationMap({ cells, onSelect, selected, className }: SituationMapProps) {
  const grid = useRef<HTMLDivElement>(null);
  return (
    <div className="overflow-x-auto pb-1">
      <div
        ref={grid}
        role="group"
        aria-label={words.situationsTested}
        onKeyDown={(event) => moveFocus(event, grid.current)}
        className={[GRID_CLASS, className].filter(Boolean).join(' ')}
      >
        <span aria-hidden="true" />
        {ACCESS_COLUMNS.map((access) => (
          <span key={access} className="self-end pb-1.5 text-meta font-semibold text-ink-muted">
            {accessWords[access]}
          </span>
        ))}
        {INCOME_ROWS.map((income, row) => (
          <Fragment key={income}>
            <span className="self-center pr-3 text-table font-semibold text-ink">{incomeBandWords[income]}</span>
            {ACCESS_COLUMNS.map((access, column) => (
              <SituationCellButton
                key={access}
                cell={findCell(cells, income, access)}
                row={row}
                column={column}
                isSelected={selected?.income === income && selected.access === access}
                onSelect={onSelect}
              />
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** Gives the API's cell for one situation, or an empty one when the API sent none. */
function findCell(cells: SituationCell[], income: IncomeLevel, access: AccessLevel): SituationCell {
  const found = cells.find((cell) => cell.income === income && cell.access === access);
  return found ?? { income, access, count: 0, worst: null, citizenIds: [] };
}

/** Moves focus to the neighbouring cell for an arrow key, stopping at the map's edges. */
function moveFocus(event: KeyboardEvent<HTMLDivElement>, grid: HTMLDivElement | null): void {
  const step = ARROW_STEPS[event.key];
  const from = (event.target as HTMLElement).closest<HTMLElement>('[data-row][data-column]');
  if (!step || !from || !grid) return;
  const row = Number(from.dataset.row) + step[0];
  const column = Number(from.dataset.column) + step[1];
  const next = grid.querySelector<HTMLElement>(`[data-row="${row}"][data-column="${column}"]`);
  if (!next) return;
  event.preventDefault();
  next.focus();
}
