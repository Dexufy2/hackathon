import { useId, useRef, useState, type Ref } from 'react';
import { Link } from 'react-router';
import { AlertCircle, ArrowLeft, Check, Circle } from 'lucide-react';
import { ActionBarActions, ActionBarLead } from '@components/ActionBar/ActionBar';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Button } from '@components/ui/button';
import { refineWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { ProblemLine } from './ProblemLine';
import { refineWorkbenchWords } from './refineLocalCopy';
import { resultsWords } from './revisionsCopy';
import type { VersionPhase } from './RefineScreen';
import { useRevealMotion } from './useRefineMotion';

// Refine's actions, the contents of the action bar pinned to the foot of the window (as on every step), so the main
// button is in reach without scrolling past the clause and its questions. On the left, Back to Issues, and while
// drafting the readiness chips. On the right, the action for where the new version is in its life. As a draft:
// "Discard draft", which asks first, and "Save as version 2 and retest", held back with its reason until the wording
// changed and an intent is ticked. While it is read: "Reading version 2". Once read: "Retest version 2", held back
// until every question is answered, then "Confirming version 2" and "Replaying 7 test citizens on version 2"; a
// stopped retest offers Try again. Confirmations and problems take a full row of the bar. Leaving with unsaved words
// asks here.

/** A move away that is held until the officer chooses. */
export interface LeaveQuestion { onLeave: () => void; onStay: () => void }

interface RefineActionsProps {
  clauseId: string;
  phase: VersionPhase;
  /** The number the draft will get. */
  draftVersion: number;
  /** The version the change starts from, which a discard leaves as it is. */
  baseVersion: number;
  ready: boolean;
  touched: boolean;
  /** Number of clauses modified in the draft. */
  modifiedCount?: number;
  /** Whether a modified clause was cleared to empty text. */
  hasEmptyChange?: boolean;
  /** Number of intents selected in the draft. */
  intentsCount?: number;
  unanswered: number;
  suiteSize: number;
  onCreate: () => void;
  onDiscard: () => void;
  onRetest: () => void;
  leave?: LeaveQuestion | null;
  /** The Retest button, so focus can land on it when the reading asks nothing. */
  retestRef?: Ref<HTMLButtonElement>;
  /** Issues, for the way back on the left of the bar. */
  issuesHref?: string;
}

/** Fills the action bar for the draft, the reading, or the read version waiting for its retest. */
export function RefineActions(props: RefineActionsProps) {
  const { clauseId, leave, issuesHref, phase } = props;
  const readinessId = useId();
  return (
    <>
      <ActionBarLead>
        {issuesHref && (
          <Button asChild variant="outline">
            <Link to={issuesHref} className="no-underline">
              <ArrowLeft aria-hidden="true" className="size-4" />
              {resultsWords.backToIssues}
            </Link>
          </Button>
        )}
        {phase.kind === 'draft' && (
          <DraftReadinessStrip
            id={readinessId}
            modifiedCount={props.modifiedCount ?? 0}
            hasEmptyChange={props.hasEmptyChange ?? false}
            intentsCount={props.intentsCount ?? 0}
          />
        )}
      </ActionBarLead>
      <PhaseActions {...props} readinessId={readinessId} />
      <InlineConfirm
        open={Boolean(leave)}
        tone="destructive"
        title={refineWords.leaveTitle}
        body={refineWords.leaveBody(clauseId)}
        confirmLabel={refineWords.leaveConfirm}
        onConfirm={() => leave?.onLeave()}
        onCancel={() => leave?.onStay()}
      />
    </>
  );
}

interface PhaseActionsProps extends RefineActionsProps {
  /** The readiness chips, which say what the draft still needs while Create is held back. */
  readinessId: string;
}

/** Shows the buttons and line for the phase the new version is in. */
function PhaseActions(props: PhaseActionsProps) {
  const { phase, draftVersion, unanswered, onRetest, retestRef } = props;
  const readingRef = useRef<HTMLDivElement>(null);
  useRevealMotion(readingRef, phase.kind === 'reading', { fromY: 4, duration: 0.18 });

  if (phase.kind === 'draft') return <DraftActions {...props} />;
  if (phase.kind === 'reading') {
    return (
      <ActionBarActions ref={readingRef}>
        <ActionWithReason label={refineWords.create(draftVersion)} busy onClick={() => undefined} />
      </ActionBarActions>
    );
  }
  const number = phase.version.number;
  return (
    <>
      <ActionBarActions>
        <ActionWithReason
          ref={retestRef}
          label={phase.error?.step === 'retesting' ? refineWords.tryAgain : refineWords.retest(number)}
          disabledReason={unanswered > 0 ? refineWords.answerFirst : undefined}
          busy={phase.step !== undefined}
          onClick={onRetest}
          className="flex-row-reverse justify-end text-right"
        />
      </ActionBarActions>
      {phase.error && <ProblemLine live className="basis-full">{phase.error.message}</ProblemLine>}
    </>
  );
}

/** The draft's actions: Discard draft, which asks first, then Save as version N and retest. While the draft isn't
 * ready, Create is held back and described by the readiness chips on the left, which already say what is missing, so
 * the bar keeps to one row instead of repeating it beside the button. */
function DraftActions({ clauseId, phase, draftVersion, baseVersion, ready, touched, onCreate, onDiscard, readinessId }: PhaseActionsProps) {
  const [asking, setAsking] = useState(false);
  const discardButton = useRef<HTMLButtonElement>(null);
  const confirmId = useId();
  const error = phase.kind === 'draft' ? phase.error : undefined;

  return (
    <>
      <ActionBarActions>
        {touched && (
          <Button
            ref={discardButton}
            variant="ghost"
            aria-expanded={asking}
            aria-controls={confirmId}
            className="underline underline-offset-3"
            onClick={() => setAsking(true)}
          >
            {refineWords.discard}
          </Button>
        )}
        <Button disabled={!ready} aria-describedby={ready ? undefined : readinessId} onClick={onCreate}>
          {refineWords.create(draftVersion)}
        </Button>
      </ActionBarActions>
      <InlineConfirm
        id={confirmId}
        open={asking && touched}
        tone="destructive"
        title={refineWords.discardTitle(clauseId)}
        body={refineWords.discardBody(baseVersion)}
        confirmLabel={refineWords.discardConfirm}
        returnFocusRef={discardButton}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onDiscard();
        }}
      />
      {error && <ProblemLine live className="basis-full">{error}</ProblemLine>}
    </>
  );
}

/** Shows live readiness pills for modified clauses and chosen intents above the draft action buttons. */
function DraftReadinessStrip({
  id,
  modifiedCount,
  hasEmptyChange,
  intentsCount,
}: {
  id: string;
  modifiedCount: number;
  hasEmptyChange: boolean;
  intentsCount: number;
}) {
  const clausesReady = modifiedCount > 0 && !hasEmptyChange;
  const intentsReady = intentsCount > 0;
  const clauseLabel = hasEmptyChange
    ? refineWorkbenchWords.clausesEmptyWarning
    : modifiedCount > 0
      ? refineWorkbenchWords.clausesReady(modifiedCount)
      : refineWorkbenchWords.clausesNeeded;
  const intentLabel = intentsReady
    ? refineWorkbenchWords.intentsReady(intentsCount)
    : refineWorkbenchWords.intentsNeeded;

  return (
    <div id={id} className="flex flex-wrap items-center gap-2">
      <ReadinessChip
        tone={hasEmptyChange ? 'error' : clausesReady ? 'ready' : 'pending'}
        label={clauseLabel}
      />
      <ReadinessChip tone={intentsReady ? 'ready' : 'pending'} label={intentLabel} />
    </div>
  );
}

/** One compact readiness pill pairing an icon shape with plain text status. */
function ReadinessChip({ tone, label }: { tone: 'ready' | 'pending' | 'error'; label: string }) {
  const classes =
    tone === 'ready'
      ? 'border-can/30 bg-can-tint text-can'
      : tone === 'error'
        ? 'border-blocked/35 bg-blocked-tint text-blocked'
        : 'border-hairline bg-panel text-ink-muted';

  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-tag border px-2 py-0.5 text-caption font-semibold tabular-nums', classes)}>
      {tone === 'ready' && <Check aria-hidden="true" className="size-3.5 shrink-0" />}
      {tone === 'error' && <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />}
      {tone === 'pending' && <Circle aria-hidden="true" className="size-3 shrink-0" />}
      <span>{label}</span>
    </span>
  );
}
