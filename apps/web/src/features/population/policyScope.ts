import type { PolicyModel, StateCode } from '@civic/core';
import { allPlaces, eastPlaces, westPlaces } from './placeGroups';

// Where the confirmed policy says it applies, read from its own words: the clauses (heading and text) and the
// reading's plain summary of each. The reading has no structured geography field, so this looks for the places the
// text names: a state or federal territory by name, Peninsular or East Malaysia, the federal territories, or a
// nationwide phrase. A place named right after "except" or "kecuali" is taken out instead. Each finding keeps the
// clause and the sentence it came from, so the screen can show its evidence rather than ask to be trusted.
// A rule required for everyone with a state condition wins over the text; a place followed by "are excluded" is taken out too.
// Nothing named means nothing is said: the screen then invents no restriction.

/** One sentence of the policy that names a place, and the clause it is in. */
export interface ScopeEvidence {
  clauseId: string;
  excerpt: string;
}

/** What the policy's words say about where it applies, or null when they name no place at all. */
export type PolicyScope =
  | { kind: 'national'; evidence: ScopeEvidence[] }
  | { kind: 'regional'; places: StateCode[]; evidence: ScopeEvidence[] };

interface PlacePattern {
  pattern: RegExp;
  places: readonly StateCode[];
}

// Proper names match case-sensitively: "perak" is also the Malay word for silver.
const STATE_PATTERNS: readonly PlacePattern[] = [
  { pattern: /\bJohor\b/g, places: ['JHR'] },
  { pattern: /\bKedah\b/g, places: ['KDH'] },
  { pattern: /\bKelantan\b/g, places: ['KTN'] },
  { pattern: /\b(?:Melaka|Malacca)\b/g, places: ['MLK'] },
  { pattern: /\bNegeri Sembilan\b/g, places: ['NSN'] },
  { pattern: /\bPahang\b/g, places: ['PHG'] },
  { pattern: /\bPerak\b/g, places: ['PRK'] },
  { pattern: /\bPerlis\b/g, places: ['PLS'] },
  { pattern: /\b(?:Pulau Pinang|Penang)\b/g, places: ['PNG'] },
  { pattern: /\bSelangor\b/g, places: ['SGR'] },
  { pattern: /\bTerengganu\b/g, places: ['TRG'] },
  { pattern: /\bKuala Lumpur\b/g, places: ['KUL'] },
  { pattern: /\bPutrajaya\b/g, places: ['PJY'] },
  { pattern: /\bSabah(?:an|ans)?\b/g, places: ['SBH'] },
  { pattern: /\bSarawak(?:ian|ians)?\b/g, places: ['SWK'] },
  { pattern: /\bLabuan\b/g, places: ['LBN'] },
];

const REGION_PATTERNS: readonly PlacePattern[] = [
  { pattern: /\b(?:Peninsular Malaysia|West Malaysia|Semenanjung(?: Malaysia)?|Malaysia Barat)\b/gi, places: westPlaces },
  { pattern: /\b(?:East Malaysia|Malaysia Timur)\b/gi, places: eastPlaces },
  { pattern: /\b(?:Federal Territor(?:y|ies)|Wilayah Persekutuan)\b(?!\s+(?:of|di)\s+[A-Z])/gi, places: ['KUL', 'PJY', 'LBN'] },
];

const NATIONAL_PATTERN =
  /\b(?:nationwide|nation-wide|throughout Malaysia|across Malaysia|all over Malaysia|(?:the )?whole of Malaysia|all states|every state|seluruh (?:negara|Malaysia)|semua negeri)\b/gi;

/** "except Sabah", "excluding the states of Sabah", "kecuali Sabah": a place named just after these is left out. */
const EXCEPT_BEFORE = /(?:\bexcept(?:\s+for|\s+in)?|\bexcluding|\bother than|\bnot including|\bkecuali|\bselain(?:\s+daripada)?)\s+(?:[\w-]+\s+){0,3}$/i;

/** "Sabah, Sarawak and Labuan are excluded": the rest of a sentence that lists places, then an exclusion phrase. */
const EXCLUDED_AFTER =
  /^(?:[\s,]+|\b(?:and|or|dan|atau|the|of|di)\b|[A-Z][\w-]*)*(?:(?:are|is|were)\s+(?:excluded|ineligible|not\s+(?:eligible|covered|included))|(?:do|does)\s+not\s+qualify|dikecualikan|tidak\s+layak)/;

/** Words that make a sentence the clearest evidence: who lives where. */
const RESIDENCE = /\b(?:live|lives|living|resident|residents|reside|domicile|born|menetap|bermastautin|tinggal)\b/i;

const MAX_EVIDENCE = 2;
const MAX_EXCERPT = 160;

/** Reads where the confirmed policy applies from its clauses and readings, or null when it names no place. */
export function detectPolicyScope(model: PolicyModel | null): PolicyScope | null {
  if (!model) return null;
  const required = requiredStateScope(model);
  if (required) return required.length === allPlaces.length ? { kind: 'national', evidence: [] } : { kind: 'regional', places: required, evidence: requiredEvidence(model) };
  const included = new Set<StateCode>();
  const excluded = new Set<StateCode>();
  const evidence: (ScopeEvidence & { strong: boolean })[] = [];
  let national = false;

  for (const { clauseId, text } of clauseTexts(model)) {
    let named = false;
    for (const { pattern, places } of [...STATE_PATTERNS, ...REGION_PATTERNS]) {
      for (const match of text.matchAll(pattern)) {
        named = true;
        const before = text.slice(Math.max(0, match.index - 48), match.index);
        const after = text.slice(match.index + match[0].length).split(/[.;]/, 1)[0] ?? '';
        const isExcluded = EXCEPT_BEFORE.test(before) || EXCLUDED_AFTER.test(after);
        for (const code of places) (isExcluded ? excluded : included).add(code);
        addEvidence(evidence, clauseId, sentenceAround(text, match.index));
      }
    }
    for (const match of text.matchAll(NATIONAL_PATTERN)) {
      national = true;
      if (!named) addEvidence(evidence, clauseId, sentenceAround(text, match.index));
    }
  }

  // The sentences that say who lives where are the clearest evidence; the others show only when there are none.
  const strong = evidence.filter((item) => item.strong);
  const shown = (strong.length > 0 ? strong : evidence).slice(0, MAX_EVIDENCE).map(({ clauseId, excerpt }) => ({ clauseId, excerpt }));
  // A nationwide phrase wins over places it also names ("nationwide, including Sabah"): never invent a restriction.
  const base = national || included.size === 0 ? allPlaces : allPlaces.filter((code) => included.has(code));
  const places = base.filter((code) => !excluded.has(code));
  if (!national && included.size === 0 && excluded.size === 0) return null;
  if (places.length === 0) return null;
  if (places.length === allPlaces.length) return { kind: 'national', evidence: shown };
  return { kind: 'regional', places, evidence: shown };
}

/** The states every covered household must be in, from rules required for everyone with a state condition, or null. */
function requiredStateScope(model: PolicyModel): StateCode[] | null {
  const rules = (model.rules as PolicyModel['rules'] | undefined) ?? [];
  const sets = rules.flatMap((rule) => (rule.kind === 'eligibility' && rule.requiredForAll ? rule.conditions : []))
    .flatMap((condition) => (condition.field === 'state' ? [condition.values] : []));
  if (sets.length === 0) return null;
  const places = allPlaces.filter((code) => sets.every((values) => values.includes(code)));
  return places.length > 0 ? places : null;
}

/** Shows the rule's own quote as the evidence for a scope taken from its state condition. */
function requiredEvidence(model: PolicyModel): ScopeEvidence[] {
  const rule = model.rules.find((item) => item.kind === 'eligibility' && item.requiredForAll && item.conditions.some((c) => c.field === 'state'));
  return rule ? [{ clauseId: rule.clauseId, excerpt: rule.quote }] : [];
}

/** The places the scope recommends: its own places, or all 16 for a nationwide policy. */
export function recommendedPlaces(scope: PolicyScope): StateCode[] {
  return scope.kind === 'regional' ? [...scope.places] : [...allPlaces];
}

/** Lists the places a selection holds that the policy's scope leaves out, in the order they were chosen. */
export function outsideScope(selected: readonly StateCode[], scope: PolicyScope | null): StateCode[] {
  if (scope?.kind !== 'regional') return [];
  return selected.filter((code) => !scope.places.includes(code));
}

/** Gives each clause's words with its reading's plain summary, so a place named in either is found. */
function clauseTexts(model: PolicyModel): { clauseId: string; text: string }[] {
  // A model is never missing its lists once the API has checked it, but a screen given a partial one must not fail.
  const clauses = (model.clauses as PolicyModel['clauses'] | undefined) ?? [];
  const readings = (model.readings as PolicyModel['readings'] | undefined) ?? [];
  return clauses.map((clause) => {
    const summary = readings.find((reading) => reading.clauseId === clause.id)?.plainSummary;
    const parts = [clause.heading, clause.text, summary].filter((part): part is string => Boolean(part?.trim()));
    // Each part ends as a sentence, so a sentence never runs on into the next part, and none ends in "..".
    const text = parts.map((part) => part.trim().replace(/[.:;,]?$/, '.')).join(' ').replace(/\s+/g, ' ');
    return { clauseId: clause.id, text };
  });
}

/** Keeps one sentence per clause as evidence, marking those that say who lives where. */
function addEvidence(list: (ScopeEvidence & { strong: boolean })[], clauseId: string, excerpt: string): void {
  const strong = RESIDENCE.test(excerpt);
  const existing = list.find((item) => item.clauseId === clauseId);
  if (!existing) list.push({ clauseId, excerpt, strong });
  else if (strong && !existing.strong) Object.assign(existing, { excerpt, strong });
}

/** Cuts out the sentence around a position, without its clause number, shortened with an ellipsis when long. */
function sentenceAround(text: string, index: number): string {
  const previous = text.lastIndexOf('. ', index);
  const start = previous >= 0 ? previous + 2 : 0;
  const stop = text.indexOf('. ', index);
  const end = stop >= 0 ? stop + 1 : text.length;
  const sentence = text.slice(start, end).trim().replace(/^\d+(?:\.\d+)*\.\s+/, '');
  return sentence.length > MAX_EXCERPT ? `${sentence.slice(0, MAX_EXCERPT - 1).trimEnd()}…` : sentence;
}
