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

export interface Journey {
  citizenId: string; version: number; outcome: Outcome; steps: JourneyStep[];
  blockedBy?: { ruleId: string; clauseId: ClauseId; requirement: string };
  unknownCause?: { kind: 'citizen_fact' | 'policy_unclear'; factKey?: FactKey; ruleId?: string; clauseId?: ClauseId };
  routeVia?: Channel;
  simulation?: SimulationNote;
}
