import type { ChangeDecision, ChangeIntent, ClauseId } from '@civic/core';

// Revision request bodies as the API reads them (apps/api/src/features/revisions/revisionWorkflow.ts and retestWorkflow.ts).

/** One clause's new wording. */
export interface ClauseEdit { clauseId: ClauseId; newText: string }

/** POST /versions: the edits, what they should do, an optional note (500 characters at most) and the issue whose AI fix was used. */
export interface VersionInput { edits: ClauseEdit[]; intents: ChangeIntent[]; note?: string; suggestionIssueId?: string }

/** POST /retests/:index/decide: approve ("This is intended") or reject ("Fix this in the next version") one citizen's change. */
export type DecisionInput = Omit<ChangeDecision, 'at'>;

/** POST /amendments/approve: the included amendments' wording (edited or as proposed) and an optional note; officer
 * marks the officer's own wording, typed on Refine with no AI draft behind it. */
export interface ApproveInput { edits: ClauseEdit[]; note?: string; officer?: boolean }

/** The stages the approval job reports in each progress event's data, in order. */
export type ApprovalStage = 'save' | 'validate' | 'replay' | 'issues' | 'regressions' | 'impact';

/** The approval job's done data: the new version, and whether its reading asked questions before the retest. */
export interface ApprovalDone { version: number; needsAnswers: boolean }
