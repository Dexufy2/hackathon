import { useId, useRef, useState } from 'react';
import { OctagonAlert } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { populationWords } from '@constants/copy';
import type { StartView } from './populationTypes';

// The screen's one primary action, "Start testing", for the end of an action bar. It says plainly that a run uses AI
// credit (the cost then shows in the top bar's spend pill). When a run would replace the last run's test citizens it
// asks first, and a failure to start, such as the AI budget being used up, shows the server's words as they are.

const w = populationWords;

export interface StartTestingProps extends StartView {
  /** Why it can't start yet, such as "Press Use this list first."; set, the button is disabled. */
  disabledReason?: string;
}

/** Shows Start testing with its AI line, the replace question when needed, and any failure to start. */
export function StartTesting({ disabledReason, replacesSuite, busy, error, onStart }: StartTestingProps) {
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmId = useId();
  const noteId = useId();

  /** Starts at once, or first asks when the last run's test citizens would be replaced. */
  const press = () => {
    if (replacesSuite) setAsking(true);
    else onStart();
  };

  return (
    <>
      <span className="ml-auto inline-flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
        {!disabledReason && (
          <span id={noteId} role="status" className="inline-flex items-center gap-2 text-table text-ink-muted">
            {busy && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-signboard animate-pulse" />}
            {busy ? w.starting : w.usesAi}
          </span>
        )}
        <ActionWithReason
          ref={trigger}
          label={w.startTesting}
          onClick={press}
          disabledReason={disabledReason}
          busy={busy}
          aria-describedby={disabledReason ? undefined : noteId}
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
    </>
  );
}
