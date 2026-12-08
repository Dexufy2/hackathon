import type { VersionInput } from '@domain/revisions';
import type { RefineDraft } from './useRefineDraft';

// The Refine and Retest jobs each project has running, kept while the app is open. A job runs on the API server whether
// or not its screen is showing, so a screen notes the job here when it starts it and picks its stream up again when the
// officer comes back. A page reload forgets them; the API has no route that finds a running job.

/** Which job: the AI's suggested wording, the reread of a new version, the search for new issues, the coordinated
 * amendment draft, or the approval that saves and retests it. */
export type RevisionJobKind = 'suggest' | 'version' | 'discovery' | 'amend' | 'approve';

/** A job a screen started: its id and what the screen needs to finish it, such as the issue it was for. */
export interface RememberedJob {
  jobId: string;
  /** The issue the job was started for: the one a suggestion or a new version is for. */
  about?: string;
  /** The ids that existed when the job started, to tell what it added: AI calls, or issues for a search. */
  known?: string[];
  /** The AI call ids logged when a search started, to tell what it cost when it ends without a run. */
  knownCalls?: string[];
  /** What a version job was sent, so its wording still shows if the officer comes back while it is read. */
  sent?: VersionInput;
  /** The draft a version job was made from, so a reading that fails after the officer came back keeps their words. */
  draft?: RefineDraft;
}

const running = new Map<string, RememberedJob>();

/** Builds the key of one kind of job for one project. */
function keyOf(kind: RevisionJobKind, projectId: string): string {
  return `${kind}:${projectId}`;
}

/** Notes a job a project has running. */
export function rememberJob(kind: RevisionJobKind, projectId: string, job: RememberedJob): void {
  running.set(keyOf(kind, projectId), job);
}

/** Finds a job of this kind the project has running, if a screen started one while the app has been open. */
export function recallJob(kind: RevisionJobKind, projectId: string): RememberedJob | undefined {
  return running.get(keyOf(kind, projectId));
}

/** Forgets a project's job of this kind once it has ended. */
export function forgetJob(kind: RevisionJobKind, projectId: string): void {
  running.delete(keyOf(kind, projectId));
}

// A confirm-and-retest a project has on its way. Each retest adds a record, so a second press, or a press after leaving
// Refine and coming back while the first is still on its way, must not start another.
const finishing = new Set<string>();

/** Claims the project's confirm-and-retest; false when one is already on its way. */
export function claimFinish(projectId: string): boolean {
  if (finishing.has(projectId)) return false;
  finishing.add(projectId);
  return true;
}

/** Lets the project's next confirm-and-retest start. */
export function releaseFinish(projectId: string): void {
  finishing.delete(projectId);
}
