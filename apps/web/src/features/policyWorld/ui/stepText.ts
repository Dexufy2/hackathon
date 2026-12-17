import { appealRoute } from '../data/journeySteps';
import type { JourneyStep, Lang } from '../types';

// Keep the source step intact and localise the rules engine's known templates at the display boundary.
// Source wording outside those templates is shown as written.

type Rewrite = [RegExp, (...parts: string[]) => string];

const FACTS: Record<string, string> = {
  'their state': 'negeri mereka',
  'household income': 'pendapatan isi rumah',
  'age': 'umur',
  'household type': 'jenis isi rumah',
  'number of eligible children': 'bilangan anak yang layak',
  'whether they are on the recipient list': 'sama ada mereka dalam senarai penerima',
  'whether they can use the app': 'sama ada mereka boleh menggunakan aplikasi',
  'whether they can reach a counter': 'sama ada mereka boleh sampai ke kaunter',
  'whether they have a helper': 'sama ada mereka ada pembantu',
  'whether they act before the deadline': 'sama ada mereka bertindak sebelum tarikh akhir',
  'citizenship': 'kewarganegaraan',
};

const VALUES: Record<string, string> = {
  'malaysian citizen': 'warganegara Malaysia',
  'not a malaysian citizen': 'bukan warganegara Malaysia',
  'married': 'berkahwin',
  'single': 'bujang',
  'single parent': 'ibu atau bapa tunggal',
  'widowed': 'balu atau duda',
  'divorced': 'bercerai',
};

const UNCHECKED: Record<string, string> = {
  'disability (oku) status': 'status OKU',
  'student status': 'status pelajar',
  'vehicle ownership': 'pemilikan kenderaan',
  'registration with an agency or registry': 'pendaftaran dengan agensi atau pendaftar',
  'occupation': 'pekerjaan',
};

const VIA: Record<string, string> = {
  'in the app': 'melalui aplikasi', 'at a counter': 'di kaunter', 'by phone': 'melalui telefon', 'through a helper': 'melalui pembantu',
};

const BARRIERS: Record<string, string> = {
  'use the app': 'menggunakan aplikasi',
  'reach a counter': 'sampai ke kaunter',
  'use the phone line': 'menggunakan talian telefon',
  'get a helper to act for them': 'mendapatkan pembantu untuk bertindak bagi pihak mereka',
};

const LIMITS: Rewrite[] = [
  [/^is under the (.+) limit$/, (limit) => `di bawah had ${limit}`],
  [/^is not under the (.+) limit$/, (limit) => `tidak di bawah had ${limit}`],
  [/^is within the (.+) limit$/, (limit) => `dalam had ${limit}`],
  [/^is over the (.+) limit$/, (limit) => `melebihi had ${limit}`],
  [/^is over the (.+) minimum$/, (limit) => `melebihi minimum ${limit}`],
  [/^is not over the (.+) minimum$/, (limit) => `tidak melebihi minimum ${limit}`],
  [/^meets the (.+) minimum$/, (limit) => `mencapai minimum ${limit}`],
  [/^is under the (.+) minimum$/, (limit) => `di bawah minimum ${limit}`],
  [/^matches the required (.+)$/, (limit) => `sepadan dengan ${limit} yang ditetapkan`],
  [/^does not match the required (.+)$/, (limit) => `tidak sepadan dengan ${limit} yang ditetapkan`],
];

const FACT_NAMES = Object.keys(FACTS).sort((a, b) => b.length - a.length).map((name) => name.replace(/[()]/g, '\\$&'));
const FACT_START = new RegExp(`^(${FACT_NAMES.join('|')})\\b\\s*`, 'i');
const NEXT_FACT = new RegExp(` and (?=(?:${FACT_NAMES.join('|')})\\b)`, 'i');

/** Capitalises the first letter. */
function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Looks a phrase up in a table, case aside; null when it is not there. */
function lookup(table: Record<string, string>, phrase: string): string | null {
  return table[phrase.trim().toLowerCase()] ?? null;
}

/** "complete verification" → "melengkapkan verification"; a verb the policy names stays as written. */
const ACTIONS: Record<string, string> = {
  activate: 'mengaktifkan akaun',
  'activate s pay global account': 'mengaktifkan akaun S Pay Global',
  acknowledge: 'mengesahkan kelayakan',
  'acknowledge eligibility': 'mengesahkan kelayakan',
  'complete verification': 'melengkapkan pengesahan',
};

export function actionInLanguage(action: string, lang: Lang): string {
  return lang === 'ms' ? lookup(ACTIONS, action) ?? doing(action) : action;
}

function doing(doIt: string): string {
  const complete = /^complete (.+)$/.exec(doIt);
  return complete ? `melengkapkan ${complete[1]}` : doIt;
}

/** A list of facts the app can't check, each in BM when it is one of the app's own names. */
function uncheckedList(list: string): string {
  return list.split(/,\s*/).map((fact) => lookup(UNCHECKED, fact) ?? fact).join(', ');
}

/** One decided condition, as in 'Household type "married" is one of those listed'; null when it fits no template. */
function condition(text: string): string | null {
  const fact = FACT_START.exec(text);
  if (!fact?.[1]) return null;
  const name = FACTS[fact[1].toLowerCase()]!;
  const rest = text.slice(fact[0].length);
  const listed = /^"(.*)" is (not )?one of those listed$/.exec(rest);
  if (listed) {
    const value = lookup(VALUES, listed[1] ?? '') ?? listed[1];
    return `${name} "${value}" ${listed[2] ? 'tiada dalam' : 'ada dalam'} senarai yang dinyatakan`;
  }
  const measured = /^(\S+) (.+)$/.exec(rest);
  if (!measured?.[1] || !measured[2]) return null;
  for (const [pattern, write] of LIMITS) {
    const limit = pattern.exec(measured[2]);
    if (limit) return `${name} ${measured[1]} ${write(...limit.slice(1))}`;
  }
  return null;
}

/** Conditions joined with "and", ending "in clause X", as coverage steps write them. */
function conditions(joined: string, clause: string): string | null {
  const parts = joined.split(NEXT_FACT).map(condition);
  if (parts.some((part) => part === null)) return null;
  return `${capital(parts.join(' dan '))} dalam fasal ${clause}`;
}

const DETAILS: Rewrite[] = [
  [/^Clause (\S+) sets no limits for this group$/, (id) => `Fasal ${id} tidak menetapkan sebarang had untuk kumpulan ini`],
  [/^Some facts are not known, so clause (\S+) can't be checked$/, (id) => `Sesetengah fakta tidak diketahui, jadi fasal ${id} tidak dapat disemak`],
  [/^(.+) is not known, so clause (\S+) can't be checked$/, (fact, id) => {
    const name = lookup(FACTS, fact) ?? fact;
    return `${capital(name)} tidak diketahui, jadi fasal ${id} tidak dapat disemak`;
  }],
  [/^The app assumed they qualify under clause (\S+) to test the later steps, because it can't check: (.+)$/,
    (id, list) => `Aplikasi menganggap mereka layak di bawah fasal ${id} untuk menguji langkah seterusnya, kerana ia tidak dapat menyemak: ${uncheckedList(list)}`],
  [/^The app can't check: (.+)$/, (list) => `Aplikasi tidak dapat menyemak: ${uncheckedList(list)}`],
  [/^On the recipient list that clause (\S+) relies on$/, (id) => `Ada dalam senarai penerima yang digunakan oleh fasal ${id}`],
  [/^Not on the recipient list, but clause (\S+) allows an appeal$/, (id) => `Tiada dalam senarai penerima, tetapi fasal ${id} membenarkan rayuan`],
  [/^Clause (\S+) allows an appeal, so it doesn't matter whether they are on the recipient list$/,
    (id) => `Fasal ${id} membenarkan rayuan, jadi tidak kira sama ada mereka dalam senarai penerima`],
  [/^Not on the recipient list, and clause (\S+) allows no appeal$/, (id) => `Tiada dalam senarai penerima, dan fasal ${id} tidak membenarkan rayuan`],
  [/^Not on the recipient list, and clause (\S+) doesn't say if an appeal is possible$/,
    (id) => `Tiada dalam senarai penerima, dan fasal ${id} tidak menyatakan sama ada rayuan boleh dibuat`],
  [/^Clause (\S+) gives no way to (.+)$/, (id, doIt) => `Fasal ${id} tidak menyediakan cara untuk ${doing(doIt)}`],
  [/^Can't (.+?) and clause (\S+) allows no other way to (.+)$/, (barriers, id, doIt) => {
    const words = barriers.split(' or ').map((barrier) => lookup(BARRIERS, barrier) ?? barrier).join(' atau ');
    return `Tidak dapat ${words} dan fasal ${id} tidak membenarkan cara lain untuk ${doing(doIt)}`;
  }],
  [/^They have a helper, but clause (\S+) doesn't say if a helper may (.+) for them$/,
    (id, doIt) => `Mereka ada pembantu, tetapi fasal ${id} tidak menyatakan sama ada pembantu boleh ${doing(doIt)} bagi pihak mereka`],
  [/^Acts in time to (.+) before the deadline in clause (\S+)$/,
    (doIt, id) => `Bertindak tepat pada masanya untuk ${doing(doIt)} sebelum tarikh akhir dalam fasal ${id}`],
  [/^Acts after the deadline to (.+), and clause (\S+) does not cover late claims$/,
    (doIt, id) => `Bertindak selepas tarikh akhir untuk ${doing(doIt)}, dan fasal ${id} tidak meliputi tuntutan lewat`],
  [/^Acts after the deadline to (.+), and clause (\S+) doesn't say what happens to late claims$/,
    (doIt, id) => `Bertindak selepas tarikh akhir untuk ${doing(doIt)}, dan fasal ${id} tidak menyatakan apa yang berlaku kepada tuntutan lewat`],
  [/^Can (.+?)( in the app| at a counter| by phone| through a helper)?, as clause (\S+) allows$/, (doIt, via, id) => {
    const how = via ? ` ${VIA[via.trim()]}` : '';
    return `Boleh ${doing(doIt)}${how}, seperti yang dibenarkan oleh fasal ${id}`;
  }],
  [/^(.+) in clause (\S+)$/, (joined, id) => conditions(joined, id) ?? `${joined} in clause ${id}`],
];

const LABELS: Rewrite[] = [
  [/^Who is covered: (.+)$/, (category) => `Siapa yang diliputi: ${category}`],
  [/^Assumed to qualify$/, () => 'Dianggap layak'],
  [/^Recipient list$/, () => 'Senarai penerima'],
  [/^How to (.+)$/, (name) => `Cara untuk ${name}`],
  [/^Deadline (?:to|for) (.+)$/, (name) => `Tarikh akhir untuk ${name}`],
];

/** Rewrites text by the first template it fits; unchanged when it fits none. */
function rewrite(text: string, rules: Rewrite[]): string {
  for (const [pattern, write] of rules) {
    const match = pattern.exec(text);
    if (match) return write(...match.slice(1).map((part) => part ?? ''));
  }
  return text;
}


const CONDITION_SENTENCE = /^(.+) in clause (\S+)$/;
const CHOICE = /^(.*?) "(.*)" is (not )?one of those listed$/;
const PLAIN_EN: Rewrite[] = [
  [/^On the recipient list that clause (\S+) relies on$/, (clause) => `The citizen is on the recipient list used by clause ${clause}.`],
  [/^Whether they can use the app is not known, so clause (\S+) can't be checked$/, (clause) => `The test could not confirm app access for clause ${clause}.`],
  [CONDITION_SENTENCE, (joined, clause) => {
    const parts = joined.split(NEXT_FACT);
    if (!parts.every((part) => condition(part) !== null)) return `${joined} in clause ${clause}`;
    return parts.map((part) => {
      const match = CHOICE.exec(part);
      if (match) {
        const [, fact, value, excluded] = match;
        const coverage = excluded ? 'outside the listed categories' : 'covered by the rule';
        if (fact?.toLowerCase() === 'citizenship') return excluded ? `Citizenship does not meet the rule (${value}).` : `Citizenship meets the rule (${value}).`;
        if (fact?.toLowerCase() === 'their state') return excluded ? `${value} is outside the listed states.` : `${value} is a covered state.`;
        return `${capital(fact ?? '')} is ${value}, which is ${coverage}.`;
      }
      const atLimit = /^(household income) (RM\S+) is within the (RM\S+) limit$/i.exec(part);
      if (atLimit && atLimit[2] === atLimit[3]) return `Monthly household income is ${atLimit[2]}, exactly at the limit.`;
      return `${capital(part.replace(/^household income (RM\S+)/i, 'monthly household income of $1'))}.`;
    }).join(' ');
  }],
];

const PLAIN_MS: Rewrite[] = [
  [/^Whether they can use the app is not known, so clause (\S+) can't be checked$/, (clause) => `Ujian tidak dapat mengesahkan akses kepada aplikasi bagi fasal ${clause}.`],
];

const APPEAL_COPY = {
  en: {
    off_list: (clause: string) => `The citizen is outside the recipient list. Clause ${clause} lets them appeal and the simulation continues on that basis. Eligibility and payment are still to be confirmed.`,
    list_unknown: (clause: string) => `The test could not confirm list membership. Clause ${clause} allows an appeal if needed, so the simulation continues. Eligibility and payment are still to be confirmed.`,
  },
  ms: {
    off_list: (clause: string) => `Warga ini tiada dalam senarai penerima. Fasal ${clause} membenarkan rayuan, maka simulasi diteruskan atas dasar itu. Kelayakan dan bayaran masih perlu disahkan.`,
    list_unknown: (clause: string) => `Ujian tidak dapat mengesahkan status dalam senarai penerima. Fasal ${clause} membenarkan rayuan jika perlu, maka simulasi diteruskan. Kelayakan dan bayaran masih perlu disahkan.`,
  },
};

export function isAppealStep(step: JourneyStep): boolean {
  return appealRoute(step) !== null;
}

/** A step's label in the officer's language. */
export function stepLabel(label: string, lang: Lang): string {
  return lang === 'ms' ? rewrite(label, LABELS) : label;
}

/** A source reason, using the original translation contract for existing consumers. */
export function stepReason(text: string, lang: Lang): string {
  return lang === 'ms' ? rewrite(text, DETAILS) : text;
}

/** The existing source translation, with the source label and reason preserved for older consumers. */
export function localStep(step: JourneyStep, lang: Lang): JourneyStep {
  return lang === 'ms' ? { ...step, label: stepLabel(step.label, lang), text: stepReason(step.text, lang) } : step;
}

/** Plain display wording for known rules-engine templates, while preserving arbitrary source text. */
export function plainStepReason(text: string, lang: Lang): string {
  if (lang === 'en') return rewrite(text, PLAIN_EN);
  const translated = rewrite(text, [...PLAIN_MS, ...DETAILS]);
  if (translated === text) return text;
  let plain = translated;
  const coverage = CONDITION_SENTENCE.exec(text);
  if (coverage?.[1] && coverage[1].split(NEXT_FACT).every((part) => condition(part) !== null)) {
    plain = plain.replace(/"([^"]+)"/g, '$1');
  }
  return plain
    .replace(/\bactivate S Pay Global account\b/gi, ACTIONS['activate s pay global account']!)
    .replace(/\bactivate\b/gi, ACTIONS.activate!)
    .replace(/\backnowledge(?: eligibility)?\b/gi, ACTIONS.acknowledge!)
    .replace(/\bmelengkapkan verification\b/gi, ACTIONS['complete verification']!);
}

/** The player-facing answer. Keep the verdict intact so appeal copy never changes the rules engine. */
export function presentStep(step: JourneyStep, lang: Lang): JourneyStep {
  const appeal = appealRoute(step);
  const text = appeal && step.clauseRef ? APPEAL_COPY[lang][appeal](step.clauseRef) : plainStepReason(step.text, lang);
  return { ...localStep(step, lang), text };
}
