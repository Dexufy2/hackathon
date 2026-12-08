import type { Citizen, FactKey } from '@civic/core';
import { stateNames } from '@constants/copy';

export const dimensions = ['Income', 'Age', 'Household', 'Geography'] as const;
export type Dimension = (typeof dimensions)[number];
export const scopes = ['Whole Malaysia', 'Peninsular Malaysia', 'East Malaysia'] as const;
export type Scope = (typeof scopes)[number];

export const capabilities = [
  { name: 'Section triage', model: 'Claude Haiku 4.5', input: 'Extracted document sections', output: 'Sections selected for detailed policy reading.' },
  { name: 'Policy reading', model: 'Claude Haiku 4.5', input: 'Policy clauses and officer answers', output: 'Structured rules, clause evidence and questions about unclear wording.' },
  { name: 'Citizen simulation', model: 'Amazon Nova 2 Lite', input: 'Policy clauses and deterministically evaluated citizen cases', output: 'Narratives, clause-linked barriers and ambiguity flags. Existing deterministic failures remain protected.' },
  { name: 'Ambiguity review', model: 'Claude Haiku 4.5', input: 'Unclear journeys with their facts and rules', output: 'An explanation of the uncertainty for officer review.' },
  { name: 'Scenario discovery', model: 'Claude Sonnet 4.6', input: 'Uncovered combinations, open issues and existing cases', output: 'Candidate edge cases to validate and test in later rounds.' },
  { name: 'Amendment proposals', model: 'Claude Sonnet 4.6', input: 'Policy clauses and selected issues', output: 'Proposed clause edits and rationale for officer approval.' },
  { name: 'Issue explanation', model: 'Claude Haiku 4.5', input: 'An issue, its witnesses and an officer question', output: 'An explanation grounded in the saved evidence.' },
  { name: 'Report writing', model: 'Claude Sonnet 4.6', input: 'Computed outcomes and assessment facts', output: 'A written summary and recommendations.' },
] as const;

export function fact(citizen: Citizen, key: FactKey) {
  return citizen.facts.find((item) => item.key === key)?.value;
}

export function place(citizen: Citizen) {
  const code = fact(citizen, 'state');
  return stateNames[code as keyof typeof stateNames] ?? 'Unknown';
}

export function groupOf(citizen: Citizen, dimension: Dimension): string {
  switch (dimension) {
    case 'Income': {
      const percentile = citizen.profile?.incomePercentile ?? 1;
      return ['P01–20', 'P21–40', 'P41–60', 'P61–80', 'P81–100'][Math.floor((percentile - 1) / 20)]!;
    }
    case 'Age': {
      const band = citizen.profile?.ageBand;
      return band === 'youth' ? 'Youth' : band === 'senior' ? '60+' : 'Working age';
    }
    case 'Household': return String(fact(citizen, 'householdType') ?? 'Unknown').replaceAll('_', ' ');
    case 'Geography': return place(citizen);
  }
}
