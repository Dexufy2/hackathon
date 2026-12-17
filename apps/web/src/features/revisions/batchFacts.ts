import type { AmendmentDraft } from '@civic/core';
import type { StageStep } from '@components/StageLoader/StageLoader';
import type { ApprovalStage, ApproveInput } from '@domain/revisions';
import { verifyWords } from './revisionsCopy';

// What the batch loop's screens work out: the approval a review sends, an amendment's reason split from its caution
// (a "Note:" sentence, or one that starts with another clause's name), and the verification steps' states.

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

/** A sentence that starts with "Note:" or "Clause <number>", in any case: where the AI's caution may begin. */
const CAUTION_START = /[.!?]\s+(note:|clause\s+(\d+))/gi;

/** Splits the AI's reason at its first sentence that starts with "Note:" or names another clause, as, for clause 4,
 * "Fixes X. Clause 5(1) also blocks Y." → { reason: "Fixes X.", caution: "Clause 5(1) also blocks Y." }. */
export function splitReason(rationale: string, clauseId: string): { reason: string; caution?: string } {
  const own = leadingNumber(clauseId);
  for (const match of rationale.matchAll(CAUTION_START)) {
    const [whole, marker = '', number] = match;
    if (number !== undefined && number === own) continue;
    const end = match.index + whole.length;
    // A "Note:" marker is dropped; a clause name stays as the caution's first words.
    const caution = rationale.slice(number === undefined ? end : end - marker.length).trim();
    if (caution === '') break;
    return { reason: rationale.slice(0, match.index + 1).trim(), caution: `${caution.charAt(0).toUpperCase()}${caution.slice(1)}` };
  }
  return { reason: rationale.trim() };
}

/** The leading number of a clause id, as "5(1)" → "5"; undefined when it has none. */
function leadingNumber(clauseId: string): string | undefined {
  return /^\d+/.exec(clauseId.trim())?.[0];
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

