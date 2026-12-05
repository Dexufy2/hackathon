import type { RetestResult, Transition } from '@civic/core';

// The rows of a retest's transition table. Core's kinds are split the way the report splits them: the catch-all
// unchanged_other becomes "No change" (same outcome) or "Other change" (such as Blocked to Unknown), and a citizen who
// can still claim because an earlier retest fixed them reads "Still fixed". Rows that matter come first: side effects,
// then intended changes, fixed, still blocked, other changes and still fixed. Citizens whose outcome simply stayed the
// same are only counted, so the table stays short.

export type RowKind = 'side_effect' | 'intended_change' | 'fixed' | 'still_broken' | 'other_change' | 'still_fixed' | 'still_works' | 'no_change';

export interface TransitionRow { transition: Transition; kind: RowKind }

export interface TableRows {
  /** The rows the table shows, side effects first. */
  listed: TransitionRow[];
  /** How many citizens kept the same outcome with nothing more to say: can still claim, or no change. */
  sameOutcome: number;
}

const ORDER: RowKind[] = ['side_effect', 'intended_change', 'fixed', 'still_broken', 'other_change', 'still_fixed', 'still_works', 'no_change'];
const COUNTED_ONLY: readonly RowKind[] = ['still_works', 'no_change'];
const MOVED_AWAY: readonly Transition['kind'][] = ['side_effect', 'intended_change'];

/** Says whether an earlier retest fixed this citizen and every retest since kept them able to claim. */
function wasFixedEarlier(citizenId: string, earlier: RetestResult[]): boolean {
  for (const result of [...earlier].reverse()) {
    const kind = result.transitions.find((transition) => transition.citizenId === citizenId)?.kind;
    if (kind === 'fixed') return true;
    if (kind !== 'still_works') return false;
  }
  return false;
}

/** Names one transition's row kind; earlier holds the retests before this one, oldest first. */
export function rowKindOf(transition: Transition, earlier: RetestResult[]): RowKind {
  if (transition.kind === 'unchanged_other') return transition.before === transition.after ? 'no_change' : 'other_change';
  if (transition.kind === 'still_works' && wasFixedEarlier(transition.citizenId, earlier)) return 'still_fixed';
  return transition.kind;
}

/** Sorts a retest into the table's rows, side effects first, and counts the citizens who only kept their outcome. */
export function tableRows(result: RetestResult, earlier: RetestResult[]): TableRows {
  const rows = result.transitions.map((transition) => ({ transition, kind: rowKindOf(transition, earlier) }));
  const listed = rows.filter((row) => !COUNTED_ONLY.includes(row.kind));
  // Array.prototype.sort is stable, so citizens of one kind keep the retest's own order.
  listed.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  return { listed, sameOutcome: rows.length - listed.length };
}

/** Lists the citizens who could claim before the change and can't now: side effects first, then intended changes. */
export function changedAway(result: RetestResult): Transition[] {
  const moved = result.transitions.filter((transition) => MOVED_AWAY.includes(transition.kind));
  return [...moved].sort((a, b) => MOVED_AWAY.indexOf(a.kind) - MOVED_AWAY.indexOf(b.kind));
}
