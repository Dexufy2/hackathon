import type { Citizen, FactKey, Outcome } from '@civic/core';
import { householdTypeWords, stateNames } from '@constants/copy';
import { OutcomeTag } from '@components/OutcomeTag/OutcomeTag';
import { cn } from '@utils/cn';

// One test citizen on one line: the name, a muted home line (ID, age, household, state) and their outcome tag. As a
// button it opens the citizen, as the witness rows on Issues do; `selected` marks the one whose card is open.
// The data has no town, so the place is the citizen's state, such as Sarawak.

const ROW = 'flex min-h-10 w-full min-w-0 items-center gap-2 rounded-control border px-2.5 py-1.5 text-left';
const BUTTON = 'cursor-pointer border-control bg-panel hover:bg-panel-hover';
const PRESSED = 'border-signboard bg-selected-soft ring-1 ring-inset ring-signboard hover:bg-selected-soft';

export interface CitizenRowProps {
  citizen: Citizen;
  outcome: Outcome;
  /** Given, the row is a button that opens this citizen. */
  onOpen?: () => void;
  /** Marks the open citizen: aria-pressed on a button, the selected look on either. */
  selected?: boolean;
  className?: string;
}

/** Shows a citizen's name, home line and outcome on one line, as a pressable button when it can open them. */
export function CitizenRow({ citizen, outcome, onOpen, selected = false, className }: CitizenRowProps) {
  const content = (
    <>
      <span className="min-w-0 shrink truncate text-table font-semibold text-ink">{citizen.name}</span>{' '}
      <HomeLine citizen={citizen} />{' '}
      <OutcomeTag outcome={outcome} className="ml-auto flex-none" />
    </>
  );
  if (!onOpen) {
    return <div className={cn(ROW, 'border-hairline bg-panel', selected && PRESSED, className)}>{content}</div>;
  }
  return (
    <button type="button" aria-pressed={selected} onClick={onOpen} className={cn(ROW, BUTTON, selected && PRESSED, className)}>
      {content}
    </button>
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
    <span className="min-w-0 shrink-[100] truncate text-meta text-ink-muted">
      <span className="font-num tabular-nums">{citizen.id}</span>
      {age !== undefined && (
        <>
          {' · '}
          <span className="font-num tabular-nums">{String(age)}</span>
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
