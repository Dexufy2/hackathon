import {
  readableJourneyStep, splitEligibility, type Journey, type JourneyStep as EngineStep, type PolicyModel, type PolicyRule,
} from '@civic/core';
import type { JourneyStep, JourneyStepResult, StepKind } from '../types';

// A citizen's walk through one policy version as Policy World plays it: each step the rules engine took, in order,
// with the clause, the engine's own plain sentence and the kind of check it is, and the amount of aid the policy
// states for the category they qualify under. Read straight from runJourney's result and the clause text; no AI call.

const RESULTS: Record<EngineStep['result'], JourneyStepResult> = { pass: 'pass', fail: 'blocked', unknown: 'unclear', info: 'info' };

const MONEY = String.raw`RM\s?(\d[\d,]*(?:\.\d+)?)`;

/**
 * Words before an amount that say it is the aid paid, not an income limit: "amount RM1,100", "receives RM300",
 * "contribution of RM600", "entitlement: RM375", "vouchers worth RM100", "sumbangan sebanyak RM500".
 */
const AID_BEFORE = new RegExp(String.raw`\b(?:amount(?:\s+of)?|receives?|receiving|(?:is|are|be)\s+paid|paid|payment\s+of|entitled\s+to|entitlements?(?:\s+of)?|grant\s+of|contribution\s+of|aid\s+of|assistance\s+of|vouchers?\s+(?:of|worth)|worth|credits?\s+of|sebanyak|bernilai)\s*:?\s*${MONEY}`, 'i');

/** An amount given per person or household, as in "RM300 per household" or "RM50 for each child". */
const AID_PER = new RegExp(String.raw`${MONEY}\s*(?:per|for each|for every|to each|each|setiap|bagi setiap)\s+(?:eligible\s+)?(?:household|person|recipient|individual|family|child|head|isi rumah|orang|penerima|keluarga|anak)\b`, 'i');

/** Words after an amount that make it a limit or a total budget, not aid: "RM5,000 and below", "RM640 million". */
const LIMIT_AFTER = /^\s*(?:(?:and|or)\s+(?:below|under|less|lower|above|more|over|higher)\b|(?:dan|atau)\s+(?:ke\s+)?(?:bawah|atas)\b|(?:million|juta|billion|bilion|mil)\b|(?:limit|cap|ceiling|threshold|a\s+month\s+or\s+(?:less|below))\b)/i;

/** Words just before an amount that make it an income limit: "income of RM4,000", "earning RM2,500", "below RM4,670". */
const LIMIT_BEFORE = /\b(?:incomes?|earn(?:s|ing)?|salary|wages?|pendapatan|gaji|below|under|exceed(?:s|ing)?|above|over|less\s+than|more\s+than|up\s+to|at\s+most|at\s+least|cap(?:ped)?|limit|threshold|ceiling|bawah|melebihi)(?:\s+(?:of|is|at|to|the|a|an))*\s*:?\s*$/i;

/** A heading in a rates table, after which each category's row names its amount. */
const RATES_HEADING = /\b(?:entitlements?|rates?|amounts?|benefits?|kadar|jumlah|nilai)\b/i;

/** Takes the engine's coverage categories as alternatives: tells a category apart from a rule everyone must meet. */
function categoryIds(model: PolicyModel): Set<string> {
  return new Set(splitEligibility(model.rules).categories.map((rule) => rule.id));
}

/**
 * The engine's steps with the coverage categories it tried as alternatives settled into one: categories are tried until
 * one passes, so a failed category before a passing or unclear one did not stop the citizen and is dropped. When every
 * category failed, only the first failure is kept. A walk that ends at the first blocked step then ends truly.
 */
function settledSteps(model: PolicyModel, journey: Journey): EngineStep[] {
  const categories = categoryIds(model);
  const isCategory = (step: EngineStep) => step.ruleId !== undefined && step.result !== 'info' && categories.has(step.ruleId);
  const tried = journey.steps.filter(isCategory);
  const settled = tried.some((step) => step.result !== 'fail');
  const firstFail = tried.find((step) => step.result === 'fail');
  return journey.steps.filter((step) => !isCategory(step) || step.result !== 'fail' || (!settled && step === firstFail));
}

/** The kind of check an engine step is, from the rule it checked; the info step is the coverage assumption. */
function kindOf(step: EngineStep, rules: Map<string, PolicyRule>, categories: Set<string>): StepKind | undefined {
  if (step.result === 'info') return 'assumed';
  const rule = step.ruleId === undefined ? undefined : rules.get(step.ruleId);
  switch (rule?.kind) {
    case 'eligibility': return categories.has(rule.id) ? 'category' : 'required';
    case 'list_required': return 'list';
    case 'step': return 'step';
    case 'deadline': return 'deadline';
    default: return undefined;
  }
}

/** The action a "How to …" or "Deadline to/for …" label names, lower-cased; null for any other label. */
function actionOf(label: string): string | null {
  return /^(?:How to|Deadline (?:to|for))\s+(.+)$/i.exec(label.trim())?.[1]?.toLowerCase() ?? null;
}

/**
 * Says whether `next` repeats `step` at the same building with the same result, so the walk shows them as one stop:
 * two recipient-list checks in a row, a step and the deadline for that same step, or the same check twice. A blocked
 * step ends the walk, and an appeal or a step the app could not check keeps its own stop, so neither is merged.
 */
function repeats(step: JourneyStep, next: JourneyStep): boolean {
  if (step.result !== next.result || step.result === 'blocked' || step.result === 'info' || step.check !== next.check) return false;
  if (appealRoute(step) || appealRoute(next)) return false;
  if (step.kind === 'list' && next.kind === 'list') return true;
  const action = actionOf(step.label) ?? (step.kind === 'step' ? step.label.trim().toLowerCase() : null);
  if (step.kind === 'step' && next.kind === 'deadline' && action !== null && action === actionOf(next.label)) return true;
  return step.label === next.label && step.clauseRef === next.clauseRef && step.kind === next.kind;
}

/** Lists two clause references as one, as in "3, 7"; one reference when they are the same. */
function joinClauses(first: string | null, second: string | null): string | null {
  const refs = [...new Set([first, second].flatMap((ref) => ref?.split(/,\s*/) ?? []))];
  return refs.length ? refs.join(', ') : null;
}

/**
 * Merges back-to-back checks that the town plays at one building with one result, so the citizen does not meet
 * "Passed" twice at the same counter. The merged step keeps the first label and kind; its reason keeps each source
 * sentence on its own line, which the display layer reads one by one.
 */
export function collapseRepeats(steps: JourneyStep[]): JourneyStep[] {
  const out: JourneyStep[] = [];
  for (const step of steps) {
    const last = out[out.length - 1];
    if (last && repeats(last, step)) {
      const texts = last.text.split('\n');
      const merged: JourneyStep = {
        ...last,
        clauseRef: joinClauses(last.clauseRef, step.clauseRef),
        text: texts.includes(step.text) ? last.text : [...texts, step.text].join('\n'),
      };
      out[out.length - 1] = merged;
    } else {
      out.push(step);
    }
  }
  return out;
}

/**
 * Turns the engine's steps into world steps, in order, with alternative coverage categories settled into one and
 * back-to-back repeats of one check at one building merged into a single stop.
 */
export function journeySteps(model: PolicyModel, journey: Journey): JourneyStep[] {
  return collapseRepeats(rawSteps(model, journey));
}

/** The engine's steps as world steps, one for one, with alternative coverage categories settled into one. */
function rawSteps(model: PolicyModel, journey: Journey): JourneyStep[] {
  const rules = new Map(model.rules.map((rule) => [rule.id, rule]));
  const categories = categoryIds(model);
  return settledSteps(model, journey).map((step) => {
    const readable = readableJourneyStep(step);
    const stop: JourneyStep = { label: readable.label, clauseRef: step.clauseId ?? null, result: RESULTS[step.result], text: readable.detail };
    const kind = kindOf(step, rules, categories);
    if (kind) stop.kind = kind;
    const unknown = journey.unknownCause;
    if (journey.assumed && step.ruleId === journey.assumed.ruleId) stop.check = 'assumed';
    if (unknown?.kind === 'not_checkable' && (unknown.ruleId ? unknown.ruleId === step.ruleId
      : step.result === 'unknown' && (!unknown.clauseId || unknown.clauseId === step.clauseId))) {
      stop.check = 'not_checkable';
    }
    return stop;
  });
}

/** Reads a number written like "1,100" or "2,500.50". */
function toNumber(digits: string | undefined): number | null {
  if (!digits) return null;
  const amount = Number(digits.replace(/,/g, ''));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

/** Says whether the amount at `index` in `text` (its match `length` long) is a limit or a budget rather than aid. */
function isLimit(text: string, index: number, length: number): boolean {
  return LIMIT_AFTER.test(text.slice(index + length, index + length + 40)) || LIMIT_BEFORE.test(text.slice(Math.max(0, index - 40), index));
}

/**
 * Reads the aid amount a clause states in words, as in "amount RM1,100", "a contribution of RM600" or "RM300 per
 * household"; null when it states none. An income limit ("earning RM5,000 and below") is never read as aid.
 */
export function amountInClause(text: string): number | null {
  for (const pattern of [AID_BEFORE, AID_PER]) {
    const global = new RegExp(pattern.source, 'gi');
    for (const match of text.matchAll(global)) {
      const money = match[0].search(/RM/i);
      if (isLimit(text, (match.index ?? 0) + money, match[0].length - money)) continue;
      const amount = toNumber(match[1]);
      if (amount !== null) return amount;
    }
  }
  return null;
}

/** The first amount in a table row that is not a limit, as in "Household RM5,000 and below … RM1,100" → 1100. */
function firstAid(row: string): number | null {
  for (const match of row.matchAll(new RegExp(MONEY, 'gi'))) {
    if (isLimit(row, match.index ?? 0, match[0].length)) continue;
    const amount = toNumber(match[1]);
    if (amount !== null) return amount;
  }
  return null;
}

/**
 * The names a category's row may go by in a rates table: "Category 1 Household – married" is also "Category 1
 * Household" and "Household"; "Household Category" is also "Household".
 */
export function categoryNames(category: string): string[] {
  const full = category.trim();
  const head = full.split(/\s+[-–—]\s+|:\s+|\s+\(/)[0]?.trim() ?? full;
  const bare = head.replace(/^(?:category|kategori)\s+\S+\s+/i, '').replace(/\s+(?:category|kategori)$/i, '').trim();
  return [...new Set([full, head, bare])].filter((name) => name.length >= 3);
}

/** Escapes text for a regular expression. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Reads a category's amount from a rates table in the clause text, as the SKAS policy lays it out: a heading such as
 * "Total Annual Entitlement", then one row per category that names the category, its income cap and its amount. The
 * row ends where the next category's row starts on a new line. Null when the text has no such row.
 */
export function amountInTable(text: string, names: string[], otherNames: string[]): number | null {
  const heading = RATES_HEADING.exec(text);
  if (!heading) return null;
  const table = text.slice(heading.index);
  const nextRow = otherNames.filter((other) => !names.some((name) => name.toLowerCase() === other.toLowerCase()));
  const rowEnd = nextRow.length ? new RegExp(String.raw`(?:^|\n)\s*(?:${nextRow.map(escapeRegExp).join('|')})\b`, 'i') : null;
  for (const name of names) {
    const start = new RegExp(String.raw`\b${escapeRegExp(name)}\b`, 'i').exec(table);
    if (!start) continue;
    const rest = table.slice(start.index + start[0].length);
    const end = rowEnd?.exec(rest)?.index ?? rest.length;
    const amount = firstAid(rest.slice(0, end));
    if (amount !== null) return amount;
  }
  return null;
}

/** The aid amount the policy states for one coverage rule: in its clause's words, or in a rates table by its name. */
function ruleAmount(model: PolicyModel, rule: PolicyRule & { kind: 'eligibility' }, otherNames: string[]): number | null {
  const own = model.clauses.find((clause) => clause.id === rule.clauseId)?.text ?? '';
  const names = categoryNames(rule.category);
  const tabled = (text: string) => amountInTable(text, names, otherNames);
  return tabled(own) ?? amountInClause(own) ?? model.clauses.filter((clause) => clause.id !== rule.clauseId)
    .map((clause) => tabled(clause.text)).find((amount) => amount !== null) ?? null;
}

/** Each coverage rule's stated amount, and the one amount the whole policy states in words when no rule has one. */
function statedAmounts(model: PolicyModel): { byRule: Map<string, number>; only: number | null } {
  const eligibility = model.rules.filter((rule): rule is PolicyRule & { kind: 'eligibility' } => rule.kind === 'eligibility');
  const names = eligibility.flatMap((rule) => categoryNames(rule.category));
  const byRule = new Map<string, number>();
  for (const rule of eligibility) {
    const amount = ruleAmount(model, rule, names);
    if (amount !== null) byRule.set(rule.id, amount);
  }
  const distinct = new Set(byRule.size ? byRule.values() : model.clauses.map((clause) => amountInClause(clause.text)).filter((amount) => amount !== null));
  return { byRule, only: distinct.size === 1 ? [...distinct][0]! : null };
}

/**
 * The aid a citizen receives in one version, in RM: the amount stated for the coverage rule they passed (a category
 * before a rule everyone must meet), 0 when they cannot claim, and null when the policy states no amount at all.
 */
export function benefitOf(model: PolicyModel, journey: Journey): number | null {
  const { byRule, only } = statedAmounts(model);
  if (byRule.size === 0 && only === null) return null;
  if (journey.outcome !== 'route_open') return 0;
  const categories = categoryIds(model);
  const passed = journey.steps.filter((step) => step.result === 'pass' && step.ruleId !== undefined && byRule.has(step.ruleId));
  const chosen = passed.find((step) => categories.has(step.ruleId!)) ?? passed[0];
  return (chosen ? byRule.get(chosen.ruleId!) : undefined) ?? only;
}

/** Whether a passed list check used the appeal provision, including older stored steps. */
export function appealRoute(step: Pick<JourneyStep, 'label' | 'kind' | 'result' | 'clauseRef' | 'text'>): 'off_list' | 'list_unknown' | null {
  if (step.result !== 'pass' || !step.clauseRef || (step.kind ?? (step.label === 'Recipient list' ? 'list' : null)) !== 'list') return null;
  const clause = step.clauseRef;
  if (step.text === `Not on the recipient list, but clause ${clause} allows an appeal`) return 'off_list';
  if (step.text === `Clause ${clause} allows an appeal, so it doesn't matter whether they are on the recipient list`) return 'list_unknown';
  return null;
}
