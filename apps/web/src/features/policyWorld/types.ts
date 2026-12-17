export type PolicyVersion = 'original' | 'amended';
export type Outcome = 'eligible' | 'blocked' | 'unclear' | 'not_covered';
export type Change = 'newly_helped' | 'newly_blocked' | 'same_helped' | 'same_blocked' | 'changed_other';

export interface WorldCitizen {
  id: string;
  displayName: string;          // deterministic, Malaysian-plausible, never a real person
  age: number | null;
  district: string;             // e.g. state or situation cell label; drives where they live
  traits: Record<string, string | number | boolean>; // income band, household size, etc.
  outcome: Record<PolicyVersion, Outcome>;
  reason: Record<PolicyVersion, { clauseRef: string | null; text: string } | null>;
  change: Change;
}

export interface WorldData {
  projectId: string;
  policyTitle: string;
  hasAmendment: boolean;        // false => toggle disabled with a plain hint
  citizens: WorldCitizen[];     // cap 200 for performance; keep every newly_helped / newly_blocked
  totals: Record<PolicyVersion, { eligible: number; blocked: number; unclear: number; notCovered: number }>;
  districts: string[];
}

export interface StoryLine { speaker: string; text: string }
export type Lang = 'en' | 'ms';

export interface GameEvents {
  onTalk(citizenId: string): void;
  onToggle(version: PolicyVersion): void;
  onQuestProgress(questId: string, done: number, total: number): void;
}
