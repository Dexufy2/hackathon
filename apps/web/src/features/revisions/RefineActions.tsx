import { useId, useRef, useState, type Ref } from 'react';
import { AlertCircle, Check, Circle } from 'lucide-react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { Button } from '@components/ui/button';
import { refineWords } from '@constants/copy';
import { cn } from '@utils/cn';
import { ProblemLine } from './ProblemLine';
import { appliesAnswersWithAi } from './refineFacts';
import { refineWorkbenchWords } from './refineLocalCopy';
import type { VersionPhase } from './RefineScreen';
import { useRevealMotion } from './useRefineMotion';

// Refine's action bar, which follows the new version through its life. As a draft: readiness chips above
// "Create version 2 and retest", held back with its reason until the wording changed and an intent is ticked,
// and "Discard draft", which asks first. While the AI reads it: "Reading version 2". Once read: "Retest version 2",
// held back until every question is answered, then "Confirming version 2" and "Replaying 7 test citizens on
// version 2"; a stopped retest offers Try again. Each press that spends AI credit says so beside it: Create (the
// AI reads the new wording), and Retest when a Clarify or Not sure answer has to be applied first. Leaving with
// unsaved words asks here.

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
}

/** Shows the action bar for the draft, the reading, or the read version waiting for its retest. */
export function RefineActions(props: RefineActionsProps) {
  const { clauseId, leave } = props;
  return (
    <div className="grid w-full gap-2">
      <PhaseActions {...props} />
      <InlineConfirm
        open={Boolean(leave)}
        tone="destructive"
        title={refineWords.leaveTitle}
        body={refineWords.leaveBody(clauseId)}
        confirmLabel={refineWords.leaveConfirm}
        onConfirm={() => leave?.onLeave()}
        onCancel={() => leave?.onStay()}
      />
    </div>
  );
}

/** Shows the buttons and line for the phase the new version is in. */
function PhaseActions(props: RefineActionsProps) {
  const { phase, draftVersion, unanswered, onRetest, retestRef } = props;
  const readingRef = useRef<HTMLDivElement>(null);
  useRevealMotion(readingRef, phase.kind === 'reading', { fromY: 4, duration: 0.18 });

  if (phase.kind === 'draft') return <DraftActions {...props} />;
  if (phase.kind === 'reading') {
    return (
      <div ref={readingRef} className="grid gap-2">
        <ActionWithReason label={refineWords.create(draftVersion)} busy onClick={() => undefined} />
      </div>
    );
  }
  const number = phase.version.number;
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ActionWithReason
          ref={retestRef}
          label={phase.error?.step === 'retesting' ? refineWords.tryAgain : refineWords.retest(number)}
          disabledReason={unanswered > 0 ? refineWords.answerFirst : undefined}
          busy={phase.step !== undefined}
          onClick={onRetest}
        />
        {appliesAnswersWithAi(phase.version) && <span className="text-meta text-ink-muted">{refineWords.confirmUsesAi}</span>}
      </div>
      {phase.error && <ProblemLine live>{phase.error.message}</ProblemLine>}
    </>
  );
}

/** The draft's actions: readiness summary, Create version N and retest, and Discard draft, which asks first. */
function DraftActions({
  clauseId,
  phase,
  draftVersion,
  baseVersion,
  ready,
  touched,
  modifiedCount = 0,
  hasEmptyChange = false,
  intentsCount = 0,
  onCreate,
  onDiscard,
}: RefineActionsProps) {
  const [asking, setAsking] = useState(false);
  const discardButton = useRef<HTMLButtonElement>(null);
  const confirmId = useId();
  const error = phase.kind === 'draft' ? phase.error : undefined;

  return (
    <>
      <DraftReadinessStrip modifiedCount={modifiedCount} hasEmptyChange={hasEmptyChange} intentsCount={intentsCount} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ActionWithReason label={refineWords.create(draftVersion)} disabledReason={ready ? undefined : refineWords.createHeld} onClick={onCreate} />
        <span className="text-meta text-ink-muted">{refineWords.createUsesAi}</span>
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
      </div>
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
      {error && <ProblemLine live>{error}</ProblemLine>}
    </>
  );
}

/** Shows live readiness pills for modified clauses and chosen intents above the draft action buttons. */
function DraftReadinessStrip({
  modifiedCount,
  hasEmptyChange,
  intentsCount,
}: {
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
    <div className="flex flex-wrap items-center gap-2">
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
