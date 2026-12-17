import { journeyOf, placeKey, stopPlan, walkLength } from '../engine';
import type { CitizenJourney, JourneyStep, Lang, Outcome, PolicyVersion, StepKind, WorldCitizen, WorldData } from '../types';
import type { HudKey } from './hudText';
import { actionInLanguage, isAppealStep } from './stepText';
import type { HudTranslate } from './storyAdapter';

export { journeyOf, walkLength };

// The citizen's journey as the HUD plays it. journeyOf and walkLength are the engine's own, so the HUD and the town
// always agree on how many markers there are and where the walk ends. Each stop is named after the building that does
// its check (engine/stops.ts), the same building the town puts its marker at.

/** The word key and number for the town stop of step `index` (0-based) of a citizen's walk under one version. */
export function placeOf(world: WorldData, citizen: WorldCitizen, version: PolicyVersion, index: number): { key: HudKey; n: number } {
  const step = journeyOf(citizen, version).steps[index];
  return { key: step ? placeKey(stopPlan(world).kindOf(step)) : 'place.other', n: index + 1 };
}

/** Says whether the walk ends at this step. As in the engine, only a blocked step stops it; unclear leads on. */
export function endsJourney(step: JourneyStep): boolean {
  return step.result === 'blocked';
}

/** The index of the last step the citizen reaches: the first blocked step, or the final step. */
export function lastReachedIndex(journey: CitizenJourney): number {
  return walkLength(journey) - 1;
}

/** One row of the ending's comparison: a step whose result differs between the versions, or that only one reaches. */
export interface StepDifference {
  label: string;
  original: JourneyStep | null;
  amended: JourneyStep | null;
}

/**
 * The kind of check a step is. Worlds built before steps kept their kind fall back to the engine's fixed labels:
 * "Who is covered: …", "Assumed to qualify", "Recipient list", "Deadline to/for …", and any other label is a step.
 */
export function stepKind(step: JourneyStep): StepKind {
  if (step.kind) return step.kind;
  if (step.result === 'info') return 'assumed';
  if (step.label.startsWith('Who is covered:')) return 'category';
  if (step.label === 'Recipient list') return 'list';
  if (/^Deadline (?:to|for) /.test(step.label)) return 'deadline';
  return 'step';
}

/** Coverage rules and categories answer the same question, "who is covered", so they pair with each other. */
function kindGroup(step: JourneyStep): string {
  const kind = stepKind(step);
  return kind === 'required' || kind === 'category' ? 'coverage' : kind;
}

/** The steps a citizen reaches under one version: up to and including the first blocked step. */
function reachedSteps(citizen: WorldCitizen, version: PolicyVersion): JourneyStep[] {
  const journey = journeyOf(citizen, version);
  return journey.steps.slice(0, lastReachedIndex(journey) + 1);
}

/**
 * Pairs each step the citizen reaches under the original with the same check under the amended version. An amendment
 * can reword a check ("All recipients — citizen resident in Sarawak" becomes "Everyone: citizen residing in
 * Sarawak"), so labels are not enough. Steps are paired within the same kind of check, most certain first: the same
 * label and clause, then the same label, then the same clause when only one check of that kind uses it, then the
 * remaining checks of that kind in the order the citizen meets them. A step only one version reaches gets a row of its
 * own, placed where the citizen meets it.
 */
export function pairedSteps(citizen: WorldCitizen): StepDifference[] {
  const original = reachedSteps(citizen, 'original');
  const amended = reachedSteps(citizen, 'amended');
  const partner = new Map<JourneyStep, JourneyStep>();
  const taken = new Set<JourneyStep>();
  const pass = (fits: (before: JourneyStep, after: JourneyStep) => boolean) => {
    for (const after of amended) {
      if (partner.has(after)) continue;
      const before = original.find((step) => !taken.has(step) && kindGroup(step) === kindGroup(after) && fits(step, after));
      if (!before) continue;
      partner.set(after, before);
      taken.add(before);
    }
  };
  const sameClauseCount = (steps: JourneyStep[], step: JourneyStep) =>
    steps.filter((other) => kindGroup(other) === kindGroup(step) && other.clauseRef === step.clauseRef).length;
  pass((before, after) => before.label === after.label && before.clauseRef === after.clauseRef);
  pass((before, after) => before.label === after.label);
  pass((before, after) => Boolean(after.clauseRef) && before.clauseRef === after.clauseRef
    && sameClauseCount(original, before) === 1 && sameClauseCount(amended, after) === 1);
  pass((before, after) => stepKind(before) === stepKind(after));
  pass(() => true);

  const rows: StepDifference[] = original.map((step) => ({ label: step.label, original: step, amended: null }));
  let at = 0;
  for (const after of amended) {
    const before = partner.get(after);
    const index = before ? rows.findIndex((row) => row.original === before) : -1;
    if (index >= 0) {
      rows[index]!.amended = after;
      at = index + 1;
    } else {
      rows.splice(at, 0, { label: after.label, original: null, amended: after });
      at += 1;
    }
  }
  return rows;
}

/** The same check under the other version, for the stop card: null when the citizen does not get that far there. */
export function otherVersionStep(citizen: WorldCitizen, version: PolicyVersion, index: number): JourneyStep | null {
  const here = journeyOf(citizen, version).steps[index];
  if (!here) return null;
  const other: PolicyVersion = version === 'original' ? 'amended' : 'original';
  return pairedSteps(citizen).find((row) => row[version] === here)?.[other] ?? null;
}

/** Use the same pairs in the stop dialog and the final comparison. */
export function journeyDifferences(citizen: WorldCitizen): StepDifference[] {
  return pairedSteps(citizen).filter(({ original, amended }) =>
    original?.result !== amended?.result || original?.text !== amended?.text ||
    original?.check !== amended?.check || original?.clauseRef !== amended?.clauseRef);
}

const changeOrder: Record<WorldCitizen['change'], number> = {
  newly_helped: 0,
  newly_blocked: 1,
  changed_other: 2,
  same_helped: 3,
  same_blocked: 4,
};

export type HelpedFilterMode = 'newly_helped' | 'eligible' | 'fallback';

/** Citizens helped by the policy: newly helped when an amendment helps people, otherwise eligible citizens, with a safe fallback. */
export function helpedCitizens(world: WorldData): { citizens: WorldCitizen[]; mode: HelpedFilterMode } {
  const sorted = [...world.citizens].sort((a, b) => changeOrder[a.change] - changeOrder[b.change] || a.displayName.localeCompare(b.displayName));
  if (world.hasAmendment) {
    const newlyHelped = sorted.filter((citizen) => citizen.change === 'newly_helped');
    if (newlyHelped.length > 0) return { citizens: newlyHelped, mode: 'newly_helped' };
    const eligibleAmended = sorted.filter((citizen) => citizen.outcome.amended === 'eligible');
    if (eligibleAmended.length > 0) return { citizens: eligibleAmended, mode: 'eligible' };
  } else {
    const eligibleOriginal = sorted.filter((citizen) => citizen.outcome.original === 'eligible');
    if (eligibleOriginal.length > 0) return { citizens: eligibleOriginal, mode: 'eligible' };
  }
  return { citizens: sorted, mode: 'fallback' };
}

export function stopPlaceName(place: ReturnType<typeof placeOf>, t: HudTranslate): string {
  return t(place.key, { n: place.n });
}

function actionFor(step: JourneyStep): string {
  const action = /^(?:How to |Deadline to )(.+)$/.exec(step.label)?.[1];
  if (action) return action;
  const noun = /^Deadline for (.+)$/.exec(step.label)?.[1] ?? step.label;
  return noun ? `complete ${noun.charAt(0).toLowerCase()}${noun.slice(1)}` : '';
}

function knownAction(action: string): string {
  return action.replace(/^activate(?: (?:the )?S Pay Global account)?$/i, 'activate')
    .replace(/^acknowledge(?: eligibility)?$/i, 'acknowledge');
}

const QUESTIONS = {
  en: {
    household: 'Does this household qualify?',
    residency: 'Does the citizen meet the citizenship and residency rules?',
    assumed: 'What did the test assume about eligibility?',
    list: 'Can the citizen pass the recipient-list check?',
    listClause: (clause: string) => `Can the citizen pass the clause ${clause} list check?`,
    activation: 'Can the citizen activate their S Pay Global account?',
    acknowledge: 'Can the citizen acknowledge their eligibility?',
    acknowledgeDeadline: 'Can the citizen acknowledge eligibility on time?',
    action: (action: string) => `Can the citizen ${action}?`,
    deadline: (action: string) => `Can the citizen ${action} on time?`,
    clause: (clause: string) => `Can the citizen meet the requirements in clause ${clause}?`,
    generic: 'Can the citizen complete this check?',
  },
  ms: {
    household: 'Adakah isi rumah ini layak?',
    residency: 'Adakah warga ini memenuhi syarat kewarganegaraan dan pemastautinan?',
    assumed: 'Apakah andaian ujian tentang kelayakan?',
    list: 'Bolehkah warga ini melepasi semakan senarai penerima?',
    listClause: (clause: string) => `Bolehkah warga ini melepasi semakan senarai penerima di bawah fasal ${clause}?`,
    activation: 'Bolehkah warga ini mengaktifkan akaun S Pay Global?',
    acknowledge: 'Bolehkah warga ini mengesahkan kelayakan?',
    acknowledgeDeadline: 'Bolehkah warga ini mengesahkan kelayakan dalam tempoh yang ditetapkan?',
    action: (action: string) => `Bolehkah warga ini ${action}?`,
    deadline: (action: string) => `Bolehkah warga ini ${action} dalam tempoh yang ditetapkan?`,
    clause: (clause: string) => `Bolehkah warga ini memenuhi syarat fasal ${clause}?`,
    generic: 'Bolehkah warga ini melepasi semakan ini?',
  },
};

/** Uses the same question for both sides of an aligned check. The source labels remain on the journey. */
export function stepQuestion(citizen: WorldCitizen, version: PolicyVersion, index: number, lang: Lang): string {
  const step = journeyOf(citizen, version).steps[index];
  const words = QUESTIONS[lang];
  if (!step) return words.generic;
  const pair = pairedSteps(citizen).find((row) => row[version] === step);
  const original = pair?.original ?? step;
  const amended = pair?.amended ?? step;
  const clause = original.clauseRef ?? amended.clauseRef;
  const fallback = clause ? words.clause(clause) : words.generic;

  switch (stepKind(original)) {
    case 'required':
    case 'category':
      if (/\b(?:citizenship|residency|resides?|residing|residents?)\b/i.test(original.label)) return words.residency;
      if (/\b(?:households?|married|single parents?)\b/i.test(original.label)) return words.household;
      return fallback;
    case 'assumed': return words.assumed;
    case 'list': {
      const hasMultipleLists = (['original', 'amended'] as const).some((side) =>
        journeyOf(citizen, side).steps.filter((item) => stepKind(item) === 'list').length > 1);
      return hasMultipleLists && clause ? words.listClause(clause) : words.list;
    }
    case 'step':
    case 'deadline': {
      const before = actionFor(original);
      const after = actionFor(amended);
      const action = knownAction(before);
      const isDeadline = stepKind(original) === 'deadline';
      if (action !== knownAction(after) || !action) return fallback;
      if (action === 'activate' && /S Pay Global/i.test(`${before} ${after}`) && !isDeadline) return words.activation;
      if (action === 'acknowledge') return isDeadline ? words.acknowledgeDeadline : words.acknowledge;
      const local = actionInLanguage(before, lang);
      if (lang === 'ms' && local === before) return fallback;
      return (isDeadline ? words.deadline : words.action)(local);
    }
  }
}

/** Agreeing checks show one reason only when both the verdict and its basis are the same. */
export function sameStepResult(step: JourneyStep | null | undefined, other: JourneyStep | null | undefined): boolean {
  return Boolean(step && other && step.result === other.result && step.check === other.check
    && step.clauseRef === other.clauseRef && isAppealStep(step) === isAppealStep(other)
    && step.text.replace(/activate S Pay Global account/g, 'activate') === other.text.replace(/activate S Pay Global account/g, 'activate'));
}

/** The most instructive contrasting resident first, keeping everyone the amendment newly blocks. */
export function contrastingCitizens(world: WorldData): WorldCitizen[] {
  if (!world.hasAmendment || helpedCitizens(world).mode === 'fallback') return [];
  const leftOut = world.citizens.filter((citizen) => citizen.outcome.amended === 'blocked' || citizen.outcome.amended === 'not_covered');
  const newlyBlocked = leftOut.filter((citizen) => citizen.change === 'newly_blocked');
  const stillLeftOut = leftOut.filter((citizen) => citizen.change !== 'newly_blocked');
  return [...newlyBlocked, ...stillLeftOut.slice(0, 1)];
}

/** Says whether a citizen's claim under one version rests on an appeal: a recipient-list check passed only by appealing. */
export function claimsOnAppeal(citizen: WorldCitizen, version: PolicyVersion): boolean {
  const journey = journeyOf(citizen, version);
  return journey.outcome === 'eligible' && journey.steps.slice(0, walkLength(journey)).some(isAppealStep);
}

/** An outcome as the player sees it: a claim that rests on an appeal is "appeal" (amber), never a plain "eligible". */
export type ShownOutcome = Outcome | 'appeal';

/** The outcome to show for a citizen under one version: "appeal" when their claim depends on winning an appeal. */
export function shownOutcome(citizen: WorldCitizen, version: PolicyVersion): ShownOutcome {
  return claimsOnAppeal(citizen, version) ? 'appeal' : journeyOf(citizen, version).outcome;
}

/**
 * The aid a citizen surely gets under one version, in RM: the stated amount only when they can claim outright, with
 * no appeal and no check the app had to assume. Null when the claim is not sure or the policy states no amount, so
 * the HUD never shows a sure amount next to an unsure outcome.
 */
export function sureAidRm(citizen: WorldCitizen, version: PolicyVersion): number | null {
  const journey = journeyOf(citizen, version);
  const amount = journey.benefitRm;
  if (journey.outcome !== 'eligible' || claimsOnAppeal(citizen, version) || journey.steps.some((step) => step.check)) return null;
  return amount !== null && Number.isFinite(amount) && amount > 0 ? amount : null;
}

/** The picker's groups: who gains aid under the amendment, who loses it, and whose result does not change. */
export type PickerGroupId = 'gains' | 'loses' | 'no_change';

export interface PickerGroup {
  id: PickerGroupId;
  /** The word key for the group's tab or heading. */
  titleKey: Extract<HudKey, 'select.gains' | 'select.loses' | 'select.noChange'>;
  citizens: WorldCitizen[];
  count: number;
}

/** How sure a claim is, from no claim (0) to a sure claim (3); an appeal or an unclear result sits between. */
function claimRank(citizen: WorldCitizen, version: PolicyVersion): number {
  const shown = shownOutcome(citizen, version);
  return shown === 'eligible' ? 3 : shown === 'appeal' ? 2 : shown === 'unclear' ? 1 : 0;
}

/**
 * Splits the town's citizens into Gains, Loses and No change, in that order, each with its count. Gains: the amendment
 * opens or firms up a claim (newly helped, or a claim now sure). Loses: it takes a claim away or makes it less sure,
 * or newly blocks them. No change: everyone else, including a change of reason with the same claim. Within a group,
 * the most instructive citizens come first, then by name. With no amendment, everyone is in No change.
 */
export function pickerGroups(world: WorldData): PickerGroup[] {
  const groups: Record<PickerGroupId, WorldCitizen[]> = { gains: [], loses: [], no_change: [] };
  const sorted = [...world.citizens].sort((a, b) => changeOrder[a.change] - changeOrder[b.change]
    || claimRank(b, 'amended') - claimRank(a, 'amended') || a.displayName.localeCompare(b.displayName));
  for (const citizen of sorted) {
    if (!world.hasAmendment) { groups.no_change.push(citizen); continue; }
    const before = claimRank(citizen, 'original');
    const after = claimRank(citizen, 'amended');
    if (citizen.change === 'newly_blocked' || after < before) groups.loses.push(citizen);
    else if (citizen.change === 'newly_helped' || after > before) groups.gains.push(citizen);
    else groups.no_change.push(citizen);
  }
  const titles = { gains: 'select.gains', loses: 'select.loses', no_change: 'select.noChange' } as const;
  return (['gains', 'loses', 'no_change'] as const).map((id) => ({ id, titleKey: titles[id], citizens: groups[id], count: groups[id].length }));
}
