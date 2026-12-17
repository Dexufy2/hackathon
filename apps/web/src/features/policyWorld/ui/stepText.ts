import type { JourneyStep, Lang } from '../types';

// The rules engine writes every step's label and reason from a small set of English templates (@civic/core's
// journeyDetails.ts and readableWording.ts). In Bahasa Malaysia mode the HUD rewrites those templates word for word,
// with no AI call. What fills a template from the policy itself, such as a category name ("Household - Married") or a
// step the policy names ("activate S Pay Global account"), is quoted from the policy and stays as the policy wrote it.
// A sentence that matches no template is shown in English, as written.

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

/** A step's label in the officer's language. */
export function stepLabel(label: string, lang: Lang): string {
  return lang === 'ms' ? rewrite(label, LABELS) : label;
}

/** A step's reason, or a citizen's reason, in the officer's language. */
export function stepReason(text: string, lang: Lang): string {
  return lang === 'ms' ? rewrite(text, DETAILS) : text;
}

/** A step with its label and reason in the officer's language. */
export function localStep(step: JourneyStep, lang: Lang): JourneyStep {
  return lang === 'ms' ? { ...step, label: stepLabel(step.label, lang), text: stepReason(step.text, lang) } : step;
}
