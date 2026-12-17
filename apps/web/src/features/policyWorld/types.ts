export type PolicyVersion = 'original' | 'amended';
export type Outcome = 'eligible' | 'blocked' | 'unclear' | 'not_covered';
export type Change = 'newly_helped' | 'newly_blocked' | 'same_helped' | 'same_blocked' | 'changed_other';

export type JourneyResult = 'pass' | 'blocked' | 'unclear' | 'skipped';

/** One stop on a citizen's journey through the policy, from the rules engine (e.g. check eligibility, show documents,
 * receive payment, spend it at the market). Steps after a blocked one are 'skipped'. */
export interface JourneyStep {
  stepId: string;
  label: string;
  result: JourneyResult;
  clauseRef: string | null;
  reason: string | null;
  amountRm?: number | null;
}

export interface WorldCitizen {
  id: string;
  displayName: string;          // deterministic, Malaysian-plausible, never a real person
  age: number | null;
  district: string;             // e.g. state or situation cell label; drives where they live
  traits: Record<string, string | number | boolean>; // income band, household size, etc.
  outcome: Record<PolicyVersion, Outcome>;
  reason: Record<PolicyVersion, { clauseRef: string | null; text: string } | null>;
  change: Change;
  /** The citizen's journey under each version, played as missions in the town. Optional while the data lane fills it;
   * the engine falls back to one stop built from outcome and reason when it is missing. */
  journey?: Record<PolicyVersion, JourneyStep[]>;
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
