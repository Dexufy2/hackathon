import type { AmendmentDraft } from '@civic/core';
import type { StageStep } from '@components/StageLoader/StageLoader';
import type { ApprovalStage, ApproveInput } from '@domain/revisions';
import { verifyWords } from './revisionsCopy';

// What the batch loop's screens work out: the approval a review sends, and the verification steps' states.

/** The officer's choice for one amendment: included or left out, and its wording. */
export interface AmendmentChoice { included: boolean; text: string }

/** Builds the approval from the officer's choices: the included amendments with their wording, trimmed. */
export function approvalOf(draft: AmendmentDraft, choices: Record<string, AmendmentChoice>): ApproveInput {
  const edits = draft.amendments.flatMap((amendment) => {
    const choice = choices[amendment.clauseId];
    return choice?.included ? [{ clauseId: amendment.clauseId, newText: choice.text.trim() }] : [];
  });
  return { edits };
}

const ORDER: readonly ApprovalStage[] = ['save', 'validate', 'replay', 'issues', 'regressions', 'impact'];

/** Lists the six verification steps with done, active and pending states from the stage that started last. */
export function verificationSteps(stage: ApprovalStage | undefined, finished: boolean): StageStep[] {
  const at = stage ? ORDER.indexOf(stage) : -1;
  return ORDER.map((id, index) => ({
    id,
    label: verifyWords.stages[id],
    state: finished || index < at ? 'done' : index === at ? 'active' : 'pending',
  }));
}

