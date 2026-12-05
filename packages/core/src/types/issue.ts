import type { ClauseId } from './policy.js';

// Shapes for issues: groups of citizens blocked or left unclear by the same clause requirement.

export type Severity = 'critical' | 'medium' | 'low';
export type IssueKind = 'no_route' | 'unclear_rule' | 'wording';
export type IssueStatus = 'open' | 'fixed' | 'reopened' | 'new';

export interface Issue {
  id: string;                                        // "CZ-001", stable per project
  key: string;                                       // `${clauseId}:${requirement}`
  kind: IssueKind; severity: Severity; type: 'confirmed' | 'judgement';
  title: string; clauseId: ClauseId; witnessIds: string[];
  firstSeenVersion: number; status: IssueStatus; history: { version: number; status: IssueStatus }[];
  aiNote?: string;                                   // only for type 'judgement'
}
