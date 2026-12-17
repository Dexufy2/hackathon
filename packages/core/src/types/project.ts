import type { ClauseId, PolicyModel } from './policy.js';
import type { Citizen, FactKey, StateCode } from './citizen.js';
import type { Journey } from './journey.js';
import type { Issue } from './issue.js';
import type { CoverageReport } from './coverage.js';
import type { ImpactDelta, PopulationImpact } from './impact.js';
import type { ChangeIntent, RetestResult } from './retest.js';
import type { AmendmentDraft, VersionAmendment } from './remediation.js';

// Shapes for a saved project: its policy versions, population, test runs, issues and AI log.

export interface PolicyVersion {
  number: number; model: PolicyModel; confirmedAt?: string; intent?: ChangeIntent[]; intentNote?: string; editedClauseIds: ClauseId[];
  aiSuggested?: true;                                // an edit used the AI's stored fix word for word; officer-typed text never sets it
  amendments?: VersionAmendment[];                   // made from an approved amendment draft: what each clause change addresses
}

export type Population = { mode: 'public'; states: StateCode[] } | { mode: 'private'; fileName: string; rowCount: number; mapping: Record<string, FactKey> };

export interface Run {
  /** Durable worker lease that owns a serverless run. */
  jobId?: string;
  id: string; version: number; status: 'running' | 'done' | 'incomplete'; rounds: number;
  /** The round an incomplete run stopped in; omitted when the run finishes. */
  stoppedRound?: number;
  journeys: Journey[]; coverage: CoverageReport; stopReason: string; startedAt: string; costUsd: number;
  populationImpact?: PopulationImpact;
  impactDelta?: ImpactDelta;
}

// backup is true when the tier's main model was down and its backup model answered.
export interface AiCall { id: string; purpose: string; modelId: string; inputTokens: number; outputTokens: number; latencyMs: number; costUsd: number; output: unknown; at: string; backup?: boolean }

// An AI-written fix for one issue, kept as a suggestion until a person turns it into a version.
export interface FixSuggestion {
  issueId: string; clauseId: ClauseId; newText: string; expectedEffect: string; tradeoff: string;
  suggestedIntents: ChangeIntent[]; at: string;
}

/** The languages the impact report can be written in: English, or Bahasa Malaysia (ISO 639-1 "ms"). */
export const REPORT_LANGUAGES = ['en', 'ms'] as const;
export type ReportLanguage = (typeof REPORT_LANGUAGES)[number];

/** An AI-written report summary as saved: markdown is the same text as a plain copy. factsHash fingerprints the facts the
 * AI was given, so a later change to the results shows the summary is out of date. */
export interface SavedReport { markdown: string; at: string; summary?: string; recommendations?: string[]; factsHash?: string }

export interface Project {
  id: string; name: string; createdAt: string; isExample: boolean;
  deletedAt?: string;
  pdfName?: string; versions: PolicyVersion[]; population?: Population;
  suite: Citizen[]; runs: Run[]; issues: Issue[]; retests: RetestResult[];
  aiLog: AiCall[]; approvals: { at: string; what: string }[];
  // The AI-written summary and recommendations in English (SavedReport). reportMs is the Bahasa Malaysia summary, kept
  // apart so neither language's saved text is ever shown for the other.
  report?: SavedReport;
  reportMs?: SavedReport;
  fixSuggestions?: FixSuggestion[];                  // the latest one per issue
  amendmentDraft?: AmendmentDraft;                   // the latest coordinated amendments, until a version is made from them
}

/** Project and run data exposed to end users, excluding internal AI accounting. */
export type RunResponse = Omit<Run, 'costUsd'>;
export type AiCallResponse = Omit<AiCall, 'costUsd'>;
export type ProjectResponse = Omit<Project, 'runs' | 'aiLog' | 'deletedAt'> & { runs: RunResponse[]; aiLog: AiCallResponse[] };
