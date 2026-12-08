import { StageLoader } from '@components/StageLoader/StageLoader';
import { Button } from '@components/ui/button';
import type { ApprovalStage } from '@domain/revisions';
import { verificationSteps } from './batchFacts';
import { ProblemLine } from './ProblemLine';
import { draftWords, verifyWords } from './revisionsCopy';

// The two waits of the batch loop, each on the shared StageLoader: drafting the coordinated amendments (one AI call),
// and the automatic verification after "Approve Version N & retest", whose six steps follow the approval job's real
// stage events: each one is done once the next has started.

interface VerificationProgressProps {
  version: number;
  stage?: ApprovalStage;
  /** The job's latest progress line, shown under the title. */
  message?: string;
  /** The retest finished and Results is opening. */
  finished?: boolean;
  error?: string;
  onBack?: () => void;
}

/** Shows the verification of a new version while it is saved, checked and retested. */
export function VerificationProgress({ version, stage, message, finished = false, error, onBack }: VerificationProgressProps) {
  const steps = verificationSteps(stage, finished);
  const done = steps.filter((step) => step.state === 'done').length;
  return (
    <StageLoader
      title={verifyWords.title(version)}
      badge={verifyWords.badge}
      statusText={message ?? verifyWords.status}
      progressPct={Math.round((done / steps.length) * 100)}
      steps={steps}
      ticker={verifyWords.status}
      actions={error ? (
        <>
          <ProblemLine>{error}</ProblemLine>
          {onBack && <Button variant="outline" onClick={onBack}>{verifyWords.backToReview}</Button>}
        </>
      ) : undefined}
    />
  );
}

/** Shows the AI drafting the coordinated amendments. */
export function DraftingProgress({ issueCount }: { issueCount?: number }) {
  return (
    <StageLoader
      title={draftWords.drafting}
      badge={draftWords.draftingBadge}
      statusText={issueCount ? draftWords.draftingStatus(issueCount) : draftWords.drafting}
      steps={[
        { id: 'group', label: draftWords.stepGroup, state: 'done' },
        { id: 'draft', label: draftWords.stepDraft, state: 'active' },
        { id: 'check', label: draftWords.stepCheck, state: 'pending' },
      ]}
    />
  );
}
