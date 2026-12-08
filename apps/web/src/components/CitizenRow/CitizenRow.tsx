import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Citizen, FactKey, Outcome } from '@civic/core';
import { householdTypeWords, outcomeChangeWords, stateNames } from '@constants/copy';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { cn } from '@utils/cn';
import { figureTextClass } from '@utils/figure';

// One test citizen on one line: the name, a muted home line (ID, age, household, state) and their outcome tag, or
// "before → after" when a retest changed it. As a button it opens the citizen, as the witness rows on Issues do;
// `selected` marks the one whose card is open (aria-current). The row's own buttons, such as Retest's "This is
// intended", sit beside it, never inside the button. The data has no town, so the place is the citizen's state.

const ROW = 'flex min-h-11 w-full min-w-0 items-start justify-between gap-2.5 rounded-control border px-3 py-2 text-left transition-colors';
const BUTTON = 'cursor-pointer border-control bg-panel hover:bg-panel-hover';
const SELECTED = 'border-signboard bg-selected-soft ring-1 ring-inset ring-signboard hover:bg-selected-soft';

export interface CitizenRowProps {
  citizen: Citizen;
  /** The outcome now; with previous, the outcome after the change. */
  outcome: Outcome;
  /** The outcome before a change; given, the row shows "before → after". */
  previous?: Outcome;
  /** Given, the row is a button that opens this citizen. */
  onOpen?: () => void;
  /** Marks the open citizen: aria-current on a button, the selected look on either. */
  selected?: boolean;
  /** Buttons at the end of the row, outside the open button, such as "This is intended" and "Fix this in the next version". */
  actions?: ReactNode;
  /** Classes for the row, or for the line holding the row and its actions when actions are given. */
  className?: string;
}

/** Shows a citizen's name, home line and outcome on one line, as a button when it can open them, with any actions. */
export function CitizenRow({ citizen, outcome, previous, onOpen, selected = false, actions, className }: CitizenRowProps) {
  const content = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-table font-semibold leading-snug text-ink">{citizen.name}</span>{' '}
        <HomeLine citizen={citizen} />
      </span>{' '}
      <span className="flex flex-none items-center gap-1.5 pt-0.5">
        {previous && (
          <>
            <OutcomeTag outcome={previous} />{' '}
            <ArrowRight data-slot="outcome-arrow" aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
            <span className="sr-only">{outcomeChangeWords.to}</span>{' '}
          </>
        )}
        <OutcomeTag outcome={outcome} />
      </span>
    </>
  );
  const look = cn(ROW, onOpen ? BUTTON : 'border-hairline bg-panel', selected && SELECTED, !actions && className);
  const row = onOpen ? (
    <button type="button" aria-current={selected || undefined} onClick={onOpen} className={look}>
      {content}
    </button>
  ) : (
    <div className={look}>{content}</div>
  );
  if (!actions) return row;
  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)}>
      <div className="min-w-0 flex-1">{row}</div>
      <div className="flex flex-none flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}

/** Writes the muted home line, such as "H2 · 67 · Widowed · Sarawak", with the ID and age in the number face. */
function HomeLine({ citizen }: { citizen: Citizen }) {
  const age = knownFact(citizen, 'age');
  const household = knownFact(citizen, 'householdType');
  const state = knownFact(citizen, 'state');
  const words = [
    household === undefined ? undefined : householdTypeWords[household as keyof typeof householdTypeWords] ?? String(household),
    state === undefined ? undefined : stateNames[state as keyof typeof stateNames] ?? String(state),
  ].filter((word): word is string => word !== undefined);
  return (
    <span className="block min-w-0 truncate text-caption text-ink-muted">
      <span className="font-num tabular-nums">{citizen.id}</span>
      {age !== undefined && (
        <>
          {' · '}
          <span className={figureTextClass}>{String(age)}</span>
        </>
      )}
      {words.map((word) => ` · ${word}`).join('')}
    </span>
  );
}

/** Reads one fact's value, or undefined when the citizen lacks it or it is unknown. */
function knownFact(citizen: Citizen, key: FactKey): string | number | boolean | undefined {
  const value = citizen.facts.find((fact) => fact.key === key)?.value;
  return value === 'unknown' ? undefined : value;
}
