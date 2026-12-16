import type { Channel, ClauseId } from './policy.js';
import type { FactKey } from './citizen.js';

// Shapes for one citizen's walk through a policy version, as decided by runJourney.

export type Outcome = 'route_open' | 'blocked' | 'excluded' | 'unknown';

export interface JourneyStep { label: string; clauseId?: ClauseId; ruleId?: string; result: 'pass' | 'fail' | 'unknown' | 'info'; detail: string }

export interface SimulationNote {
  practicalBarriers: string[];
  unclearClauseNote?: string;
  clauseIds: ClauseId[];
  flag: 'none' | 'procedural_barrier' | 'unclear_clause';
}

// Why an outcome is unknown: the citizen lacks a fact (citizen_fact), the rule's own wording leaves it open
// (policy_unclear, the only cause that is a fault in the policy), or the rule needs a fact no field can hold
// (not_checkable, a limit of what the app can check, naming those facts in unchecked).
export type UnknownCauseKind = 'citizen_fact' | 'policy_unclear' | 'not_checkable';

export interface Journey {
  citizenId: string; version: number; outcome: Outcome; steps: JourneyStep[];
  blockedBy?: { ruleId: string; clauseId: ClauseId; requirement: string };
  unknownCause?: { kind: UnknownCauseKind; factKey?: FactKey; ruleId?: string; clauseId?: ClauseId; unchecked?: string[] };
  routeVia?: Channel;
  simulation?: SimulationNote;
  // Who is covered depends on facts the app can't check (a data limit), so the journey went on as if the citizen
  // qualifies, to test the later clauses. Present on any outcome reached that way; names the facts assumed.
  assumed?: { ruleId: string; clauseId: ClauseId; unchecked: string[] };
}
