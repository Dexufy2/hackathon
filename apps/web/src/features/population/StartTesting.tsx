import { useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, OctagonAlert } from 'lucide-react';
import { ActionBar } from '@components/ActionBar/ActionBar';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Button } from '@components/ui/button';
import { populationWords } from '@constants/copy';
import { populationLocalWords } from './populationCopy';
import type { StartView } from './populationTypes';

// The screen's action bar, pinned to the foot of the window as on Prepare: Back to Prepare on the left, and the one
// primary action, Start simulation, on the right.
// Once this policy check has been tested, the bar says when and on whom beside Start simulation, and that starting
// again replaces those results, so the page never looks like a first setup. Start simulation is described by that
// line and by the simulation plan above it, so a screen reader hears both with the button. When a run would replace
// the last run's test citizens it asks first, and a failure to start shows why.

const w = populationWords;

export interface StartTestingProps extends StartView {
  /** Why it can't start yet, such as "Press Use this list first."; set, the button is disabled. */
  disabledReason?: string;
  /** The id of the simulation plan, which describes the button once it can start. */
  planId?: string;
  /** Goes back to Prepare. */
  onBack?: () => void;
}

/** Shows Back, Start simulation with its reason or the plan as its description, the replace question, and any failure. */
export function StartTesting({ disabledReason, planId, onBack, replacesSuite, testedBefore, busy, error, onStart }: StartTestingProps) {
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmId = useId();
  const noteId = useId();
  const testedId = useId();

  /** Starts at once, or first asks when the last run's test citizens would be replaced. */
  const press = () => {
    if (replacesSuite) setAsking(true);
    else onStart();
  };
  const describedBy = [testedBefore ? testedId : null, planId, busy ? noteId : null].filter(Boolean).join(' ') || undefined;

  return (
    <ActionBar data-slot="population-actions">
      {onBack && (
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {w.back}
        </Button>
      )}
      <span className="ml-auto inline-flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
        {testedBefore && !busy && (
          <p id={testedId} data-tested-before="" className="max-w-[48ch] text-right text-table text-ink">
            {testedBefore}
            <span className="text-ink-muted">{` ${populationLocalWords.replacesResults}`}</span>
          </p>
        )}
        {busy && (
          <span id={noteId} role="status" className="inline-flex items-center gap-2 text-table text-ink-muted">
            <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-signboard" />
            {w.starting}
          </span>
        )}
        <ActionWithReason
          ref={trigger}
          label={w.startTesting}
          trailingIcon={<ArrowRight aria-hidden="true" className="size-4" />}
          onClick={press}
          disabledReason={disabledReason}
          busy={busy}
          aria-describedby={disabledReason ? undefined : describedBy}
          aria-expanded={replacesSuite ? asking : undefined}
          aria-controls={replacesSuite ? confirmId : undefined}
        />
      </span>
      <InlineConfirm
        id={confirmId}
        open={asking}
        title={w.replaceSuite}
        confirmLabel={w.startTesting}
        tone="destructive"
        returnFocusRef={trigger}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onStart();
        }}
      />
      {error && (
        <p role="alert" className="flex w-full basis-full items-start gap-2 text-table font-semibold text-blocked">
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </ActionBar>
  );
}
