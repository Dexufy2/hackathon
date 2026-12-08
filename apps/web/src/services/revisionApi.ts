import type { Result, RetestResult } from '@civic/core';
import type { JobStarted } from '@domain/jobs';
import type { ApproveInput, DecisionInput, VersionInput } from '@domain/revisions';
import { apiSend } from './apiClient';
import { projectPath } from './apiPaths';

// Revision routes: read an edit into a new version, retest a version against the one before it, record the officer's
// decision on a side effect or an intended change, and the batch loop: draft coordinated amendments, then approve them.

/** Starts the job that rereads the edited clauses into a new, unconfirmed version; its done event carries the number. */
export function startVersion(projectId: string, input: VersionInput): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'versions'), input);
}

/** Replays the saved suite on the latest confirmed version and the one before it, with no AI call. */
export function retestVersion(projectId: string, toVersion: number): Promise<Result<RetestResult>> {
  return apiSend<RetestResult>('POST', projectPath(projectId, 'versions', toVersion, 'retest'));
}

/** Records approve or reject for one citizen's side effect or intended change in the retest at this index. */
export function decideChange(projectId: string, retestIndex: number, input: DecisionInput): Promise<Result<RetestResult>> {
  return apiSend<RetestResult>('POST', projectPath(projectId, 'retests', retestIndex, 'decide'), input);
}

/** Starts the job that asks the AI once for coordinated amendments to these issues; its done event carries the draft. */
export function startAmendments(projectId: string, issueIds: string[]): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'amendments'), { issueIds });
}

/** Starts the job that saves the approved amendments as the next version, confirms it and retests it. */
export function approveAmendments(projectId: string, input: ApproveInput): Promise<Result<JobStarted>> {
  return apiSend<JobStarted>('POST', projectPath(projectId, 'amendments', 'approve'), input);
}
