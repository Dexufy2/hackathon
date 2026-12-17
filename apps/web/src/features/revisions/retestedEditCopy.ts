// Feature-local UI copy for editing clauses in place on Refine's "Version N is retested" screen. Plain English,
// sentence case, short. Kept apart from the shared copy tables so it can change without touching them.

/** Counts clauses in words, such as "1 clause" or "2 clauses". */
function clauseCount(count: number): string {
  return `${count} ${count === 1 ? 'clause' : 'clauses'}`;
}

/** Labels, tags, bar lines and questions for the inline clause editor. */
export const retestedEditWords = {
  edit: 'Edit',
  editLabel: (clauseId: string) => `Edit clause ${clauseId}`,
  undo: 'Undo',
  undoLabel: (clauseId: string) => `Undo your edit to clause ${clauseId}`,
  cancel: 'Cancel',
  done: 'Done',
  save: 'Save & retest',
  wordingLabel: (clauseId: string) => `New wording for clause ${clauseId}`,
  emptyWording: 'Write the new wording, or press Cancel to keep it as it is.',
  editedTag: 'Edited, not saved',
  /** The clause tab on an edited clause: its version N wording, with the officer's change marked. */
  editedTab: (clauseId: string, version: number) => `Clause ${clauseId} · version ${version}, your edit marked`,
  editedLine: (count: number, nextVersion: number) =>
    `${clauseCount(count)} edited. Saving makes version ${nextVersion} and retests it.`,
  finishFirst: 'Press Done on each open clause before you save.',
  discardTitle: 'Discard your changes?',
  discardBody: (clauseId: string) => `Your new wording for clause ${clauseId} will be lost.`,
  discardConfirm: 'Discard',
  keepEditing: 'Keep editing',
  undoTitle: 'Undo your edit?',
  undoBody: (clauseId: string, version: number) => `Clause ${clauseId} goes back to its version ${version} wording.`,
  undoConfirm: 'Undo edit',
  leaveTitle: 'Leave without saving?',
  leaveBody: "Your clause edits aren't saved yet.",
  leaveConfirm: 'Leave without saving',
} as const;
