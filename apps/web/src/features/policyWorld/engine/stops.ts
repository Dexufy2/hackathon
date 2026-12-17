import type { JourneyStep, PolicyVersion, WorldCitizen, WorldData } from '../types';
import { journeyOf } from './journey';

// Which building in town each journey step is checked at, read from what the step checks. Pure and deterministic, so
// the 3D town, its signs and the HUD's stop names always agree, and the same policy always builds the same town.
//
// A step's label comes from the rules engine (@civic/core journeyDetails): "Who is covered: <category>", "Recipient
// list", "How to <step>" or the step's own noun, and "Deadline to <step>". The words of the label pick the building:
//   coverage that names citizenship or residence  -> Registration office
//   coverage by household, income or category     -> Assessment office
//   recipient lists and registering               -> Registration office
//   identity cards, certificates, forms           -> Documents counter
//   apps, phone lines and online services         -> Service centre
//   payments, accounts and bank details           -> Payment counter
//   spending aid credit or vouchers               -> Market
//   applying, claiming and acknowledging          -> Aid office
// A deadline is kept where the action it times is done. A step whose words name no building goes where the same
// clause's other steps go, else to the Service centre, the town's general counter.

export const STOP_KINDS = ['aidOffice', 'assessment', 'registry', 'documents', 'payment', 'market', 'service'] as const;
export type StopKind = (typeof STOP_KINDS)[number];

/** How many civic buildings stand round the plaza; a policy needing more shares the Service centre for the rarest. */
export const MAX_CIVIC_BUILDINGS = 5;

const DEADLINE = /^deadline\s+(?:to|for)\s+(.+)$/i;
const COVERAGE = /^(?:who is covered|assumed to qualify)\b/i;
const SENIOR = /\bsenior\s+citizens?\b/gi;
const RESIDENCE = /\b(?:citizens?|citizenship|nationality|residents?|residen(?:ce|cy)|residing|resides?|domicile|warganegara|pemastautin|bermastautin)\b/i;

/** Words that name a building, tried in this order; the first that matches wins. */
const WORDS: readonly [StopKind, RegExp][] = [
  ['market', /\b(?:utili[sz]e[sd]?|utili[sz]ing|spend(?:ing)?|spent|redeem(?:ing)?|shop(?:ping)?|buy(?:ing)?|purchases?|credits?|vouchers?|groceries|goods)\b/i],
  ['documents', /\b(?:documents?|identity|ic|mykad|certificates?|proof|verify|verification|evidence|forms?|upload|photos?|payslips?|statements?)\b/i],
  ['service', /\b(?:apps?|install(?:ation)?|download|online|portal|website|log\s*in|login|digital|internet|phone|hotline|helpline|e-?mail)\b/i],
  ['payment', /\b(?:pay|paid|payments?|payouts?|accounts?|bank(?:ing)?|wallet|e-?wallet|cash|disburse(?:d|ment)?|collect(?:ion)?|transfer|withdraw(?:al)?|receive|amount|money)\b/i],
  ['registry', /\b(?:recipient\s+list|lists?|listed|register(?:ed)?|registration|registry|enrol(?:l?ment)?)\b/i],
  ['aidOffice', /\b(?:apply|application|claims?|acknowledge(?:ment)?|appeals?|requests?|consent|accept(?:ance)?|submit|aid|assistance|bantuan)\b/i],
  ['assessment', /\b(?:income|households?|means|eligib\w*|qualif\w*|assess\w*|categor\w*|criteria|salary|earn\w*|age|aged)\b/i],
];

/** The building a step's words name, or null when they name none (as "How to activate"). */
export function kindByWords(label: string): StopKind | null {
  const text = label.trim();
  const deadline = DEADLINE.exec(text);
  if (deadline?.[1]) return kindByWords(deadline[1]);
  if (COVERAGE.test(text)) return RESIDENCE.test(text.replace(SENIOR, '')) ? 'registry' : 'assessment';
  for (const [kind, words] of WORDS) if (words.test(text)) return kind;
  return null;
}

/** Every step of a world's journeys, both versions, in a fixed order: citizens as listed, original then amended. */
function* everyWalk(world: WorldData): Generator<JourneyStep[]> {
  for (const citizen of world.citizens) {
    yield journeyOf(citizen, 'original').steps;
    yield journeyOf(citizen, 'amended').steps;
  }
}

/** The stop plan of a world: which building each step uses, which buildings the town needs, and which leads the plaza. */
export interface StopPlan {
  /** The building a step is checked at. Every step of every journey in the world maps to one of `kinds`. */
  kindOf(step: Pick<JourneyStep, 'label' | 'clauseRef'>): StopKind;
  /** The buildings the town needs, the walk's first building first, then in the order journeys usually reach them. */
  kinds: StopKind[];
  /** The building most walks start at, raised at the head of the plaza facing the spawn point. */
  head: StopKind;
}

const plans = new WeakMap<WorldData, StopPlan>();

/** The stop plan for a world, worked out once and shared by the town, its signs and the HUD. */
export function stopPlan(world: WorldData): StopPlan {
  const cached = plans.get(world);
  if (cached) return cached;
  const plan = planFor(world);
  plans.set(world, plan);
  return plan;
}

function planFor(world: WorldData): StopPlan {
  // A clause's steps share a building, so a step named only by a verb ("How to activate") goes where its clause's
  // other steps go, the same under either version.
  const byClause = new Map<string, StopKind>();
  for (const steps of everyWalk(world)) {
    for (const step of steps) {
      const kind = kindByWords(step.label);
      if (kind && step.clauseRef && !byClause.has(step.clauseRef)) byClause.set(step.clauseRef, kind);
    }
  }
  const raw = (step: Pick<JourneyStep, 'label' | 'clauseRef'>): StopKind =>
    kindByWords(step.label) ?? (step.clauseRef ? byClause.get(step.clauseRef) : undefined) ?? 'service';

  const count = new Map<StopKind, number>();
  const firsts = new Map<StopKind, number>();
  const reach = new Map<StopKind, number[]>();
  for (const steps of everyWalk(world)) {
    const seen = new Set<StopKind>();
    steps.forEach((step, index) => {
      const kind = raw(step);
      count.set(kind, (count.get(kind) ?? 0) + 1);
      if (index === 0) firsts.set(kind, (firsts.get(kind) ?? 0) + 1);
      if (seen.has(kind)) return;
      seen.add(kind);
      reach.set(kind, [...(reach.get(kind) ?? []), index]);
    });
  }

  const order = (kind: StopKind) => STOP_KINDS.indexOf(kind);
  const head = [...firsts].sort((a, b) => b[1] - a[1] || order(a[0]) - order(b[0]))[0]?.[0] ?? 'aidOffice';
  const used = [...count.keys()];
  if (!used.includes(head)) used.push(head);

  // Too many kinds for the plaza: keep the head and the busiest others, and send the rarest to the Service centre.
  const shared = new Map<StopKind, StopKind>();
  if (used.length > MAX_CIVIC_BUILDINGS) {
    const others = used.filter((kind) => kind !== head && kind !== 'service')
      .sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0) || order(a) - order(b));
    const keep = new Set<StopKind>([head, 'service', ...others.slice(0, MAX_CIVIC_BUILDINGS - (head === 'service' ? 1 : 2))]);
    for (const kind of used) if (!keep.has(kind)) shared.set(kind, 'service');
  }
  const final = (kind: StopKind) => shared.get(kind) ?? kind;

  const meanReach = (kind: StopKind) => {
    const all = STOP_KINDS.filter((other) => final(other) === kind).flatMap((other) => reach.get(other) ?? []);
    return all.length ? all.reduce((sum, value) => sum + value, 0) / all.length : Number.POSITIVE_INFINITY;
  };
  const kinds = [...new Set(used.map(final))]
    .filter((kind) => kind !== head)
    .sort((a, b) => meanReach(a) - meanReach(b) || order(a) - order(b));

  return { kindOf: (step) => final(raw(step)), kinds: [head, ...kinds], head };
}

/** The HUD word key that names a building. */
export function placeKey(kind: StopKind): `place.${StopKind}` {
  return `place.${kind}`;
}

export interface ChangedStopInfo {
  /** Primary civic building whose rule changes most between original and amended. */
  kind: StopKind;
  /** Clause reference most strongly tied to the change, if any. */
  clauseRef: string | null;
  /** 'opened' when the amendment helps/opens access here; 'restricted' when it primarily blocks. */
  direction: 'opened' | 'restricted';
  newlyHelped: number;
  newlyBlocked: number;
}

/** Finds the counterpart step in the other policy version by matching building kind + clauseRef, falling back to index. */
function pairStep(
  step: JourneyStep,
  index: number,
  otherSteps: readonly JourneyStep[],
  plan: StopPlan,
): JourneyStep | undefined {
  const stepKind = plan.kindOf(step);
  if (step.clauseRef) {
    const exact = otherSteps.find((other) => other.clauseRef === step.clauseRef && plan.kindOf(other) === stepKind);
    if (exact) return exact;
    const sameClause = otherSteps.find((other) => other.clauseRef === step.clauseRef);
    if (sameClause) return sameClause;
  }
  const atIndex = otherSteps[index];
  if (atIndex && plan.kindOf(atIndex) === stepKind) return atIndex;
  return otherSteps.find((other) => plan.kindOf(other) === stepKind);
}

/**
 * Identifies which civic building's check changes between original and amended across the town's citizens, so the 3D
 * town can physically open/close its counter shutter, swap its status sign, and pan to it on T.
 */
export function changedStopInfo(world: WorldData, plan: StopPlan = stopPlan(world)): ChangedStopInfo | null {
  if (!world.hasAmendment) return null;
  const scores = new Map<string, { kind: StopKind; clauseRef: string | null; weight: number }>();
  let newlyHelped = 0;
  let newlyBlocked = 0;

  for (const citizen of world.citizens) {
    if (citizen.change === 'newly_helped') newlyHelped += 1;
    if (citizen.change === 'newly_blocked') newlyBlocked += 1;
    const weight = citizen.change === 'newly_helped' || citizen.change === 'newly_blocked'
      ? 4
      : citizen.change === 'changed_other'
        ? 2
        : 1;
    const origSteps = journeyOf(citizen, 'original').steps;
    const amendSteps = journeyOf(citizen, 'amended').steps;
    const recorded = new Set<string>();

    origSteps.forEach((step, idx) => {
      const other = pairStep(step, idx, amendSteps, plan);
      if (!other || other.result !== step.result || other.label !== step.label) {
        const kind = plan.kindOf(step);
        const key = `${kind}:${step.clauseRef ?? ''}`;
        if (recorded.has(key)) return;
        recorded.add(key);
        const cur = scores.get(key) ?? { kind, clauseRef: step.clauseRef, weight: 0 };
        cur.weight += other && other.result !== step.result ? weight * 2 : weight;
        scores.set(key, cur);
      }
    });
  }

  const best = [...scores.values()].sort(
    (a, b) => b.weight - a.weight || STOP_KINDS.indexOf(a.kind) - STOP_KINDS.indexOf(b.kind),
  )[0];
  if (!best) return null;

  return {
    kind: best.kind,
    clauseRef: best.clauseRef,
    direction: newlyHelped >= newlyBlocked ? 'opened' : 'restricted',
    newlyHelped,
    newlyBlocked,
  };
}

export type StepDiffBadge = 'original-unclear' | 'original-blocked' | 'amended-open' | 'amended-blocked' | null;

/**
 * Classifies whether a single stop on a citizen's journey changed between original and amended, so its 3D marker
 * displays an unmistakable amber "?" / red "!" under original and flips to an emerald "✓" beacon under amended.
 */
export function stepDiffBadge(
  citizen: WorldCitizen,
  version: PolicyVersion,
  stepIndex: number,
  plan: StopPlan,
): StepDiffBadge {
  const steps = journeyOf(citizen, version).steps;
  const step = steps[stepIndex];
  if (!step) return null;
  const otherVersion: PolicyVersion = version === 'original' ? 'amended' : 'original';
  const otherSteps = journeyOf(citizen, otherVersion).steps;
  const counterpart = pairStep(step, stepIndex, otherSteps, plan);

  if (version === 'original') {
    if (step.result === 'blocked' && (!counterpart || counterpart.result !== 'blocked')) return 'original-blocked';
    if (step.result === 'unclear' && (!counterpart || counterpart.result === 'pass')) return 'original-unclear';
    return null;
  }

  // Amended version
  if (step.result === 'pass' && counterpart && (counterpart.result === 'unclear' || counterpart.result === 'blocked')) {
    return 'amended-open';
  }
  if (step.result === 'blocked' && (!counterpart || counterpart.result !== 'blocked')) {
    return 'amended-blocked';
  }
  return null;
}
