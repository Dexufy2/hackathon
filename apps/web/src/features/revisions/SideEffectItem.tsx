import { useId, useRef, useState } from 'react';
import type { ChangeDecision, Citizen, Transition } from '@civic/core';
import { ApprovalLine } from '@components/ApprovalLine/ApprovalLine';
import { CitizenRow } from '@components/CitizenRow/CitizenRow';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { RecordChange } from '@components/RecordChange/RecordChange';
import { Button } from '@components/ui/button';
import { retestWords } from '@constants/copy';
import { ProblemLine } from './ProblemLine';
import type { DecideHandler } from './SideEffectBanner';
import { useRecordFocus } from './useRecordFocus';

// One citizen the change took the claim away from: their row with before → after, then "This is intended" and "Fix
// this in the next version" (which records the call; nothing is reverted). Each asks first, inline, in the layout's
// words. Once decided, the buttons give way to the quiet record of the decision and when it was made; focus moves to
// that record so it isn't lost with the buttons.

type Choice = ChangeDecision['decision'];

/** The row wraps its buttons under the citizen once both no longer fit beside each other. */
const ROW_LAYOUT = 'flex-wrap [&>:first-child]:min-w-72';
/** Lets the button group shrink to the row's width so its two buttons stack on a phone instead of overflowing. */
const ACTIONS_WRAP = '[&>:last-child]:max-w-full [&>:last-child]:flex-initial';

interface SideEffectItemProps {
  transition: Transition;
  citizen?: Citizen;
  /** The decision already recorded for this citizen, if any. */
  decision?: ChangeDecision;
  /** The version that will have to put an undone change right. */
  nextVersion: number;
  onDecide?: DecideHandler;
}

/** Shows one citizen the change moved away from Can claim, with the two choices or the decision already made. */
export function SideEffectItem({ transition, citizen, decision, nextVersion, onDecide }: SideEffectItemProps) {
  const [asking, setAsking] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intendedButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const { recordRef, expectRecord } = useRecordFocus(decision ? `${decision.decision} ${decision.at}` : undefined);
  const confirmId = useId();
  const who = citizen ?? placeholderCitizen(transition.citizenId);

  /** Sends the chosen decision; on failure keeps the question open and shows the server's words. */
  const decide = async (choice: Choice) => {
    if (!onDecide) return;
    setBusy(true);
    setError(null);
    const answer = await onDecide(transition.citizenId, choice);
    setBusy(false);
    if (answer.ok) {
      expectRecord();
      setAsking(null);
    } else setError(answer.error);
  };

  const words = asking === 'reject' ? undoWords(who.name, nextVersion) : intendedWords(who.name);
  const actions =
    onDecide && !decision ? (
      <>
        <Button ref={intendedButton} variant="outline" size="sm" aria-expanded={asking === 'approve'} aria-controls={confirmId} onClick={() => setAsking('approve')}>
          {retestWords.intended}
        </Button>
        <Button ref={undoButton} variant="outline" size="sm" aria-expanded={asking === 'reject'} aria-controls={confirmId} onClick={() => setAsking('reject')}>
          {retestWords.undo}
        </Button>
      </>
    ) : undefined;

  return (
    <li className="min-w-0">
      <CitizenRow
        citizen={who}
        previous={transition.before}
        outcome={transition.after}
        actions={actions}
        className={actions ? `${ROW_LAYOUT} ${ACTIONS_WRAP}` : ROW_LAYOUT}
      />
      <InlineConfirm
        id={confirmId}
        open={asking !== null}
        tone={asking === 'reject' ? 'destructive' : 'default'}
        busy={busy}
        returnFocusRef={asking === 'reject' ? undoButton : intendedButton}
        onCancel={() => setAsking(null)}
        onConfirm={() => void decide(asking ?? 'approve')}
        {...words}
      />
      {error && <ProblemLine className="mt-2">{error}</ProblemLine>}
      {decision && (
        <RecordChange value={`${decision.decision} ${decision.at}`} className="mt-2 block">
          <div ref={recordRef} tabIndex={-1}>
            <ApprovalLine what={decision.decision === 'approve' ? retestWords.markedIntended : retestWords.askedToUndo} at={decision.at} />
          </div>
        </RecordChange>
      )}
    </li>
  );
}

/** The "This is intended" question in the layout's words. */
function intendedWords(name: string) {
  return { title: retestWords.intendedTitle, body: retestWords.intendedBody(name), confirmLabel: retestWords.intendedConfirm };
}

/** The "Fix this in the next version" question in the layout's words, naming the version that must put it right. */
function undoWords(name: string, nextVersion: number) {
  return { title: retestWords.undoTitle(name), body: retestWords.undoBody(name, nextVersion), confirmLabel: retestWords.undoConfirm };
}

/** Stands in for a citizen no longer in the suite, so the row still shows their id. */
function placeholderCitizen(id: string): Citizen {
  return { id, name: id, story: '', facts: [], origin: 'pairwise', round: 0, createdInVersion: 0 };
}
