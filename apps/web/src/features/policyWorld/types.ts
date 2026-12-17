export type PolicyVersion = 'original' | 'amended';
export type Outcome = 'eligible' | 'blocked' | 'unclear' | 'not_covered';
export type Change = 'newly_helped' | 'newly_blocked' | 'same_helped' | 'same_blocked' | 'changed_other';

export type JourneyStepResult = 'pass' | 'blocked' | 'unclear' | 'info';

/**
 * What kind of check a step is, from the rule the engine checked: a coverage rule everyone must meet, a coverage
 * category, the assumption made when coverage could not be checked, the recipient list, a step to take, or a deadline.
 * The two versions' steps are paired by kind and order, since an amendment can reword a check's label.
 */
export type StepKind = 'required' | 'category' | 'assumed' | 'list' | 'step' | 'deadline';

/** One stop on a citizen's journey through the policy, straight from the rules engine's run (no AI call). */
export interface JourneyStep {
  label: string; clauseRef: string | null; result: JourneyStepResult; text: string; check?: 'assumed' | 'not_checkable';
  kind?: StepKind;
}

/** A citizen's whole journey under one version. benefitRm is the stated amount for their category: 0 when not paid,
 * null when the policy states none. */
export interface CitizenJourney { steps: JourneyStep[]; outcome: Outcome; benefitRm: number | null }

export interface WorldCitizen {
  id: string;
  displayName: string;          // deterministic, Malaysian-plausible, never a real person
  age: number | null;
  district: string;             // e.g. state or situation cell label; drives where they live
  traits: Record<string, string | number | boolean>; // income band, household size, etc.
  outcome: Record<PolicyVersion, Outcome>;
  reason: Record<PolicyVersion, { clauseRef: string | null; text: string } | null>;
  change: Change;
  /** The citizen's journey under each version, played as missions in the town. */
  journey: Record<PolicyVersion, CitizenJourney>;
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
