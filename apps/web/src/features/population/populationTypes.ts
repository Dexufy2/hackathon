import type { FactKey, StateCode } from '@civic/core';
import type { CsvPreview, IncomeLimit, MappingSummary, StateEvidence } from '@domain/population';

// The shapes the Population screen is drawn from. PopulationRoute fills them from the API; PopulationScreen and its
// panels only read them and call their handlers.

/** Public data (DOSM figures for chosen places) or the organisation's own CSV list. */
export type PopulationMode = 'public' | 'private';

/** One place's official figures, plus the year of its income figures, which the evidence answer leaves out. */
export interface PlaceEvidence extends StateEvidence {
  incomeYear: number;
}

/** The DOSM figures for every place, as the evidence panel needs them. */
export interface PlaceFigures {
  status: 'loading' | 'ready' | 'failed';
  /** The confirmed reading's income line, or null when the policy sets none. */
  incomeLimit: IncomeLimit | null;
  byPlace: Partial<Record<StateCode, PlaceEvidence>>;
}

/** The public choice: the places chosen, and their figures. */
export interface PlacesView {
  selected: StateCode[];
  onChange: (next: StateCode[]) => void;
  figures: PlaceFigures;
  onRetryFigures: () => void;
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

/** Starting a test run from this screen. */
export interface StartView {
  busy: boolean;
  error: string | null;
  /** True when a run would replace the last run's test citizens, so starting asks first. */
  replacesSuite: boolean;
  onStart: () => void;
}

/** What the pre-launch summary above Start testing describes: the chosen places' names, or the own list's usable rows
 * (null until its check has counted them). */
export type LaunchFacts =
  | { mode: 'public'; places: string[] }
  | { mode: 'private'; rows: number | null };
