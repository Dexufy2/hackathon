import type { Citizen, Clause, FixSuggestion, Issue, Journey } from '@civic/core';

// Issue answers as the API sends them (apps/api/src/features/issues/issueWorkflow.ts and services/ai/issueExplainer.ts).
// The web never imports the API, so the shapes are declared again here and must stay equal to it.

/** One row of GET /issues; in public mode a blocking issue carries its impact line, such as "This issue blocks…". */
export type ListedIssue = Issue & { impact?: string };

/** A test citizen of an issue, with the journey replayed on the latest confirmed version. */
export interface Witness { citizen: Citizen; journey: Journey }

/** GET /issues/:issueId: the issue, its clause (null once the clause is gone), its witnesses and the latest AI fix. */
export interface IssueDetail { issue: Issue; clause: Clause | null; witnesses: Witness[]; suggestion?: FixSuggestion }

/** POST /issues/:issueId/ask: the AI's answer and the clauses it cites. Show it as Suggested by AI. */
export interface IssueAnswer { answer: string; clauseIds: string[] }
