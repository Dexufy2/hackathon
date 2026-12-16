import type { DataPack, FactKey, PolicyDomain, StateCode } from '@civic/core';
import type { CsvPreview, IncomeLimit, MappingSummary } from '@domain/population';
import type { PolicyScope } from './policyScope';

// The shapes the Population screen is drawn from. PopulationRoute fills them from the API; PopulationScreen and its
// panels only read them and call their handlers.

/** Official DOSM data (figures for chosen places) or the organisation's own CSV list (Upload custom population). */
export type PopulationMode = 'public' | 'private';

/** The DOSM data pack and what the confirmed reading asks of it, as the population profile needs them. */
export interface PlaceFigures {
  status: 'loading' | 'ready' | 'failed';
  /** The data pack, once loaded. */
  pack: DataPack | null;
  /** The confirmed reading's income line, or null when the policy sets none. */
  incomeLimit: IncomeLimit | null;
  /** The OpenDOSM domains relevant to the policy, which decide the profile's first figures. */
  domains: PolicyDomain[];
}

/** The public choice: the places chosen, their figures, and where the policy says it applies. */
export interface PlacesView {
  selected: StateCode[];
  onChange: (next: StateCode[]) => void;
  figures: PlaceFigures;
  onRetryFigures: () => void;
  /** Where the confirmed policy applies, read from its words; null when they name no place. */
  scope: PolicyScope | null;
}

/** Where the quality check of the current column mapping stands. */
export type ListCheck =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'done'; summary: MappingSummary }
  | { status: 'failed'; error: string };

/** The own-list choice: the uploaded file, its mapping and its quality check, with what the officer can do to them. */
export interface OwnListView {
  fileName: string | null;
  /** The list's columns, in file order: an upload's headers, or a saved list's mapped columns. A column set to
   * "Not used" keeps its row. */
  columns: string[];
  /** The upload's headers, guessed mapping and first rows; null for a list saved on an earlier visit. */
  preview: CsvPreview | null;
  /** Which fact each used column holds; columns left out are not used. */
  mapping: Record<string, FactKey>;
  /** The row count saved with a list from an earlier visit. */
  savedRows: number | null;
  /** The name of the file being uploaded; a list already loaded stays on show, and can't change, until it answers. */
  uploading: string | null;
  uploadError: string | null;
  check: ListCheck;
  /** True once the project holds this list with this mapping and some rows can be used: after Use this list, or after
   * the check of a list saved on an earlier visit. A check of any other mapping saves nothing and never sets it. */
  inUse: boolean;
  using: boolean;
  useError: string | null;
  onUpload: (file: File) => void;
  /** Sets the fact a column holds; null leaves the column unused. */
  onMappingChange: (column: string, fact: FactKey | null) => void;
  onUseList: () => void;
  onRecheck: () => void;
  /** Sets the list aside when the officer switches to public data: it stays loaded, but is no longer the one to test. */
  onSetAside: () => void;
}

/** What switching mode does, asked before the switch: the words, and whether it removes the officer's choice. */
export interface SwitchConsequence {
  words: string;
  removes: boolean;
}

/** Starting a test run (Start simulation) from this screen. */
export interface StartView {
  busy: boolean;
  error: string | null;
  /** True when a run would replace the last run's test citizens, so starting asks first. */
  replacesSuite: boolean;
  /** When the last test ran and on whom, as in "Tested on 6 Dec 2026, 17:34 with Sarawak."; undefined before the first. */
  testedBefore?: string;
  onStart: () => void;
}
