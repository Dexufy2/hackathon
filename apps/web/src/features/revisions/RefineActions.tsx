import { useId, useRef, useState, type Ref } from 'react';
import { Hourglass } from 'lucide-react';
import type { PolicyVersion } from '@civic/core';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { InlineConfirm } from '@components/InlineConfirm/InlineConfirm';
import { JobProgressLine } from '@components/JobProgressLine/JobProgressLine';
import { Button } from '@components/ui/button';
import { refineWords } from '@constants/copy';
import { ProblemLine } from './ProblemLine';
import type { VersionPhase } from './RefineScreen';

// Refine's action bar, which follows the new version through its life. As a draft: "Create version 2 and retest",
// held back with its reason until the wording changed and an intent is ticked, and "Discard draft", which asks first.
// While the AI reads it: "Reading version 2". Once read: "Retest version 2", held back until every question is
// answered, then "Confirming version 2" and "Replaying 7 test citizens on version 2"; a stopped retest offers Try
// again. Each press that spends AI credit says so beside it: Create (the AI reads the new wording), and Retest when a
// Clarify or Not sure answer has to be applied first. Leaving with unsaved words asks here.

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
  const { phase, draftVersion, suiteSize, unanswered, onRetest, retestRef } = props;
  if (phase.kind === 'draft') return <DraftActions {...props} />;
  if (phase.kind === 'reading') {
    return (
      <>
        <ActionWithReason label={refineWords.create(draftVersion)} busy onClick={() => undefined} />
        <JobProgressLine status="running" last={phase.last} runningText={refineWords.reading(phase.version)} />
      </>
    );
  }
  const number = phase.version.number;
  const step = phase.step === 'confirming' ? refineWords.confirming(number) : phase.step === 'retesting' ? refineWords.replaying(suiteSize, number) : undefined;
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
      <p role="status" className="flex items-start gap-2 text-table empty:hidden">
        {step && (
          <>
            <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
            <span className="text-ink">{step}</span>
          </>
        )}
      </p>
      {phase.error && <ProblemLine live>{phase.error.message}</ProblemLine>}
    </>
  );
}

/** Says whether confirming this version asks the AI: it is unconfirmed and a question was answered Clarify or Not sure. */
function appliesAnswersWithAi(version: PolicyVersion): boolean {
  if (version.confirmedAt) return false;
  return version.model.questions.some((question) => question.answer?.kind === 'clarify' || question.answer?.kind === 'not_sure');
}

/** The draft's actions: Create version N and retest, and Discard draft, which asks first. */
function DraftActions({ clauseId, phase, draftVersion, baseVersion, ready, touched, onCreate, onDiscard }: RefineActionsProps) {
  const [asking, setAsking] = useState(false);
  const discardButton = useRef<HTMLButtonElement>(null);
  const confirmId = useId();
  const error = phase.kind === 'draft' ? phase.error : undefined;
  return (
    <>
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
