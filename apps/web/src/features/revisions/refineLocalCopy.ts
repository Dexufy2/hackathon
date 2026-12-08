// Feature-local UI copy for the multi-clause Refine workbench. Plain English, sentence case, active voice,
// complementing @constants/copy without altering shared copy tables.

/** Labels, counts and hints for multi-clause drafting and review on the Refine screen. */
export const refineWorkbenchWords = {
  clausesHeading: (version: number) => `Clauses in version ${version}`,
  clausesSummary: (included: number, modified: number) => {
    const includedText = `${included} ${included === 1 ? 'clause' : 'clauses'} in draft`;
    if (modified === 0) return `${includedText} · none modified yet`;
    return `${includedText} · ${modified} modified`;
  },
  addClauseButton: (available: number) => (available > 0 ? `Add clause (${available} available)` : 'All clauses added'),
  addClauseShort: 'Add clause',
  closePicker: 'Done',
  pickerTitle: (version: number) => `Add clauses to version ${version}`,
  pickerHint: 'Select any policy clauses you want to update together in this single version.',
  pickerSearchLabel: 'Search policy clauses',
  pickerSearchPlaceholder: 'Filter by clause number or wording...',
  pickerClearSearch: 'Clear search',
  pickerCount: (shown: number, total: number) => {
    const unit = total === 1 ? 'clause' : 'clauses';
    return shown === total ? `${total} ${unit}` : `${shown} of ${total} ${unit}`;
  },
  pickerNoMatch: (query: string) => `No clauses match "${query}".`,
  pickerAdd: 'Add',
  pickerAdded: 'Added',
  pickerAddAria: (clauseId: string) => `Add clause ${clauseId} to this version`,
  pickerRemoveAria: (clauseId: string) => `Remove clause ${clauseId} from this version`,
  primaryBadge: 'Issue clause',
  additionalBadge: 'Added clause',
  editedBadge: 'Edited',
  unchangedBadge: 'Unchanged',
  emptyBadge: 'Empty wording',
  resetWording: 'Reset wording',
  resetWordingAria: (clauseId: string) => `Reset wording for clause ${clauseId}`,
  beforeLabel: (version: number) => `Current wording · version ${version}`,
  afterLabel: (version: number) => `Proposed wording · version ${version}`,
  clausesReady: (modified: number) => `${modified} ${modified === 1 ? 'clause' : 'clauses'} modified`,
  clausesNeeded: 'Edit at least 1 clause',
  clausesEmptyWarning: 'A modified clause cannot be blank',
  intentsReady: (count: number) => `${count} ${count === 1 ? 'intent' : 'intents'} chosen`,
  intentsNeeded: 'Pick at least 1 intent',
  noteCounter: (used: number, max: number) => `${used} / ${max}`,
  clauseJumpAria: (clauseId: string, edited: boolean) =>
    `Jump to clause ${clauseId} (${edited ? 'edited' : 'unchanged'})`,
  clausePillRemoveAria: (clauseId: string) => `Remove clause ${clauseId} from draft strip`,
  sentChangesHeading: (count: number, version: number) =>
    `${count} ${count === 1 ? 'clause' : 'clauses'} in version ${version}`,
  pageMeta: (page: number) => `page ${page}`,
} as const;
