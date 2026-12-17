import { appealRoute } from '../data/journeySteps';
import type { JourneyStep, JourneyStepResult, Lang } from '../types';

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

/** Actions the engine names, in Bahasa Malaysia; any other action is the policy's own wording and is quoted. */
const ACTIONS: Record<string, string> = {
  activate: 'mengaktifkan akaun',
  'activate s pay global account': 'mengaktifkan akaun S Pay Global',
  acknowledge: 'mengesahkan kelayakan',
  'acknowledge eligibility': 'mengesahkan kelayakan',
  'complete verification': 'melengkapkan pengesahan',
  'install s pay global app': 'memasang aplikasi S Pay Global',
  apply: 'memohon',
  register: 'mendaftar',
  'complete registration': 'melengkapkan pendaftaran',
  'complete application': 'melengkapkan permohonan',
  'complete payment': 'melengkapkan bayaran',
  'complete acknowledgement': 'melengkapkan pengesahan kelayakan',
};

/** Verbs a policy's step often starts with, so "install the app" reads "memasang the app" only for the verb. */
const VERBS: Record<string, string> = {
  activate: 'mengaktifkan', acknowledge: 'mengesahkan', apply: 'memohon', register: 'mendaftar', install: 'memasang',
  submit: 'menghantar', upload: 'memuat naik', verify: 'mengesahkan', update: 'mengemas kini', claim: 'menuntut',
  collect: 'mengambil', open: 'membuka', confirm: 'mengesahkan', download: 'memuat turun', complete: 'melengkapkan',
};

export function actionInLanguage(action: string, lang: Lang): string {
  return lang === 'ms' ? doing(action) : action;
}

/**
 * An action in Bahasa Malaysia: the app's own words where it knows them, else the verb in BM with the policy's own
 * object quoted ("memasang “the S Pay Global app”"), else the whole action quoted as the policy's wording.
 */
function doing(doIt: string): string {
  const known = lookup(ACTIONS, doIt);
  if (known) return known;
  const [verb, ...rest] = doIt.trim().split(/\s+/);
  const bm = verb ? VERBS[verb.toLowerCase()] : undefined;
  if (bm) return rest.length ? `${bm} “${rest.join(' ')}”` : bm;
  return `melaksanakan langkah “${doIt.trim()}”`;
}

/** An action in English as a sentence uses it: "activate their S Pay Global account", "install the S Pay Global app". */
function enAction(doIt: string): string {
  return doIt.replace(/^activate S Pay Global account$/i, 'activate their S Pay Global account')
    .replace(/^install S Pay Global app$/i, 'install the S Pay Global app');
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

/** Labels the app writes itself for a step whose name is a noun ("Verification"), in Bahasa Malaysia. */
const NOUN_LABELS: Record<string, string> = {
  verification: 'Pengesahan', registration: 'Pendaftaran', application: 'Permohonan', payment: 'Bayaran',
  acknowledgement: 'Pengesahan kelayakan', 'apply for aid': 'Memohon bantuan',
};

const LABELS: Rewrite[] = [
  [/^Who is covered: (.+)$/, (category) => `Siapa yang diliputi: “${category}”`],
  [/^Assumed to qualify$/, () => 'Dianggap layak'],
  [/^Recipient list$/, () => 'Senarai penerima'],
  [/^How to (.+)$/, (name) => `Cara untuk ${doing(name)}`],
  [/^Deadline to (.+)$/, (name) => `Tarikh akhir untuk ${doing(name)}`],
  [/^Deadline for (.+)$/, (name) => `Tarikh akhir untuk ${doing(`complete ${name}`)}`],
  [/^(.+)$/, (name) => lookup(NOUN_LABELS, name) ?? `“${name}”`],
];

/** Rewrites text by the first template it fits; unchanged when it fits none. */
function rewrite(text: string, rules: Rewrite[]): string {
  for (const [pattern, write] of rules) {
    const match = pattern.exec(text);
    if (match) return write(...match.slice(1).map((part) => part ?? ''));
  }
  return text;
}

/** Lower-cases the first letter. */
function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Ends a sentence with a full stop unless it has one. */
function sentence(text: string): string {
  const trimmed = text.trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/** Joins words as a list: "a", "a or b", "a, b or c". */
function orList(items: string[], or: string): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} ${or} ${items[items.length - 1]}`;
}

/** What the app can't check, in reading order: "disability (OKU) status or occupation". */
function uncheckedWords(list: string, lang: Lang): string {
  const facts = list.split(/,\s*/).map((fact) => (lang === 'ms' ? lookup(UNCHECKED, fact) ?? `“${fact}”` : lowerFirst(fact).replace(/\(oku\)/i, '(OKU)')));
  return orList(facts, lang === 'ms' ? 'atau' : 'or');
}

/** A fact named as the object of "We don't know …": "whether they can use the app", "their household income". */
function unknownFactEn(fact: string): string {
  const words = lowerFirst(fact.trim());
  if (/^(?:whether|their)\b/.test(words)) return words;
  if (words === 'number of eligible children') return 'how many eligible children they have';
  return `their ${words}`;
}

const CONDITION_SENTENCE = /^(.+) in clause (\S+)$/;
const CHOICE = /^(.*?) "(.*)" is (not )?one of those listed$/;
const MEASURED = /^(.+?) (\S+) ((?:is|meets|matches|does) .+)$/;

/** One decided coverage condition as a short English sentence, without its clause. */
function conditionEn(part: string): string {
  const choice = CHOICE.exec(part);
  if (choice) {
    const [, fact = '', value = '', excluded] = choice;
    const name = fact.toLowerCase();
    if (name === 'citizenship') return `${excluded ? 'they do not meet' : 'they meet'} the citizenship rule (${value})`;
    if (name === 'their state') return `${value} is ${excluded ? 'not ' : ''}one of the states covered`;
    return `their ${name}, ${value}, is ${excluded ? 'not ' : ''}covered`;
  }
  const measured = MEASURED.exec(part);
  if (!measured) return lowerFirst(part);
  const [, fact = '', value = '', verdict = ''] = measured;
  if (/^household income$/i.test(fact)) {
    const atLimit = /^is within the (RM\S+) limit$/.exec(verdict);
    if (atLimit && atLimit[1] === value) return `their household income is ${value} a month, exactly at the limit`;
    return `their household income of ${value} a month ${verdict}`;
  }
  return `their ${fact.toLowerCase()}, ${value}, ${verdict}`;
}

/** One decided coverage condition as a short Bahasa Malaysia phrase, without its clause; null when it fits no template. */
function conditionMs(part: string): string | null {
  const fact = FACT_START.exec(part);
  if (!fact?.[1]) return null;
  const name = FACTS[fact[1].toLowerCase()]!;
  const rest = part.slice(fact[0].length);
  const listed = /^"(.*)" is (not )?one of those listed$/.exec(rest);
  if (listed) {
    // A state is a proper name, the same in both languages; any other value the app has no word for is quoted.
    const value = lookup(VALUES, listed[1] ?? '') ?? (name === FACTS['their state'] ? listed[1] : `“${listed[1]}”`);
    return `${name} ${value} ${listed[2] ? 'tidak diliputi' : 'diliputi'}`;
  }
  const measured = /^(\S+) (.+)$/.exec(rest);
  if (!measured?.[1] || !measured[2]) return null;
  const income = name === 'pendapatan isi rumah';
  const atLimit = income && /^is within the (RM\S+) limit$/.exec(measured[2]);
  if (atLimit && atLimit[1] === measured[1]) return `${name} ${measured[1]} sebulan, tepat pada had`;
  for (const [pattern, write] of LIMITS) {
    const limit = pattern.exec(measured[2]);
    if (limit) return `${name} ${measured[1]}${income ? ' sebulan' : ''} ${write(...limit.slice(1))}`;
  }
  return null;
}

/** Coverage conditions as short sentences led by their clause: "Under clause 4, their household type, married, is covered." */
function coverage(joined: string, clause: string, lang: Lang): string | null {
  const parts = joined.split(NEXT_FACT);
  if (!parts.every((part) => condition(part) !== null)) return null;
  const words = lang === 'ms' ? parts.map(conditionMs) : parts.map(conditionEn);
  if (words.some((part) => part === null)) return null;
  const [first, ...rest] = words as string[];
  const lead = lang === 'ms' ? `Di bawah fasal ${clause}, ${first}` : `Under clause ${clause}, ${first}`;
  return [lead, ...rest.map(capital)].map(sentence).join(' ');
}

const VIA_EN = /( in the app| at a counter| by phone| through a helper)?/.source;

const PLAIN_EN: Rewrite[] = [
  [/^On the recipient list that clause (\S+) relies on$/, (id) => `They are on the recipient list in clause ${id}.`],
  [/^Not on the recipient list, and clause (\S+) allows no appeal$/, (id) => `They are not on the recipient list. Clause ${id} allows no appeal.`],
  [/^Not on the recipient list, and clause (\S+) doesn't say if an appeal is possible$/,
    (id) => `They are not on the recipient list. Clause ${id} does not say if they can appeal.`],
  [/^Not on the recipient list, but clause (\S+) allows an appeal$/,
    (id) => `They are not on the recipient list. Clause ${id} lets them appeal, so the result is not certain yet.`],
  [/^Clause (\S+) allows an appeal, so it doesn't matter whether they are on the recipient list$/,
    (id) => `We don't know if they are on the recipient list. Clause ${id} lets them appeal if they are not, so the result is not certain yet.`],
  [/^Clause (\S+) sets no limits for this group$/, (id) => `Clause ${id} covers this group with no limits.`],
  [/^Some facts are not known, so clause (\S+) can't be checked$/, (id) => `Some facts are missing, so clause ${id} can't be checked.`],
  [/^(.+) is not known, so clause (\S+) can't be checked$/, (fact, id) => `We don't know ${unknownFactEn(fact)}, so clause ${id} can't be checked.`],
  [/^The app assumed they qualify under clause (\S+) to test the later steps, because it can't check: (.+)$/,
    (id, list) => `The app can't check ${uncheckedWords(list, 'en')}. It assumed they qualify under clause ${id} to test the later steps.`],
  [/^The app can't check: (.+)$/, (list) => `The app can't check ${uncheckedWords(list, 'en')}.`],
  [/^Clause (\S+) gives no way to (.+)$/, (id, doIt) => `Clause ${id} gives no way to ${enAction(doIt)}.`],
  [/^Can't (.+?) and clause (\S+) allows no other way to (.+)$/,
    (barriers, id, doIt) => `They can't ${barriers}. Clause ${id} gives no other way to ${enAction(doIt)}.`],
  [/^They have a helper, but clause (\S+) doesn't say if a helper may (.+) for them$/,
    (id, doIt) => `They have a helper. Clause ${id} does not say if a helper may ${enAction(doIt)} for them.`],
  [/^Acts in time to (.+) before the deadline in clause (\S+)$/, (doIt, id) => `They ${enAction(doIt)} before the clause ${id} deadline.`],
  [/^Acts after the deadline to (.+), and clause (\S+) does not cover late claims$/,
    (doIt, id) => `They miss the deadline to ${enAction(doIt)}. Clause ${id} does not accept late claims.`],
  [/^Acts after the deadline to (.+), and clause (\S+) doesn't say what happens to late claims$/,
    (doIt, id) => `They miss the deadline to ${enAction(doIt)}. Clause ${id} does not say what happens to late claims.`],
  [new RegExp(`^Can (.+?)${VIA_EN}, as clause (\\S+) allows$`), (doIt, via, id) => `They can ${enAction(doIt)}${via}, as clause ${id} allows.`],
  [CONDITION_SENTENCE, (joined, id) => coverage(joined, id, 'en') ?? sentence(`${joined} in clause ${id}`)],
];

const PLAIN_MS: Rewrite[] = [
  [/^On the recipient list that clause (\S+) relies on$/, (id) => `Mereka ada dalam senarai penerima di bawah fasal ${id}.`],
  [/^Not on the recipient list, and clause (\S+) allows no appeal$/, (id) => `Mereka tiada dalam senarai penerima. Fasal ${id} tidak membenarkan rayuan.`],
  [/^Not on the recipient list, and clause (\S+) doesn't say if an appeal is possible$/,
    (id) => `Mereka tiada dalam senarai penerima. Fasal ${id} tidak menyatakan sama ada mereka boleh merayu.`],
  [/^Not on the recipient list, but clause (\S+) allows an appeal$/,
    (id) => `Mereka tiada dalam senarai penerima. Fasal ${id} membenarkan rayuan, jadi keputusannya belum pasti.`],
  [/^Clause (\S+) allows an appeal, so it doesn't matter whether they are on the recipient list$/,
    (id) => `Tidak diketahui sama ada mereka dalam senarai penerima. Fasal ${id} membenarkan rayuan jika tiada, jadi keputusannya belum pasti.`],
  [/^Clause (\S+) sets no limits for this group$/, (id) => `Fasal ${id} meliputi kumpulan ini tanpa sebarang had.`],
  [/^Some facts are not known, so clause (\S+) can't be checked$/, (id) => `Sesetengah fakta tiada, jadi fasal ${id} tidak dapat disemak.`],
  [/^(.+) is not known, so clause (\S+) can't be checked$/, (fact, id) => {
    const name = lookup(FACTS, fact) ?? `“${fact}”`;
    return name.startsWith('sama ada')
      ? `Tidak diketahui ${name}, jadi fasal ${id} tidak dapat disemak.`
      : `${capital(name)} tidak diketahui, jadi fasal ${id} tidak dapat disemak.`;
  }],
  [/^The app assumed they qualify under clause (\S+) to test the later steps, because it can't check: (.+)$/,
    (id, list) => `Aplikasi tidak dapat menyemak ${uncheckedWords(list, 'ms')}. Ia menganggap mereka layak di bawah fasal ${id} untuk menguji langkah seterusnya.`],
  [/^The app can't check: (.+)$/, (list) => `Aplikasi tidak dapat menyemak ${uncheckedWords(list, 'ms')}.`],
  [/^Clause (\S+) gives no way to (.+)$/, (id, doIt) => `Fasal ${id} tidak menyediakan cara untuk ${doing(doIt)}.`],
  [/^Can't (.+?) and clause (\S+) allows no other way to (.+)$/, (barriers, id, doIt) => {
    const words = barriers.split(' or ').map((barrier) => lookup(BARRIERS, barrier) ?? `“${barrier}”`).join(' atau ');
    return `Mereka tidak dapat ${words}. Fasal ${id} tidak menyediakan cara lain untuk ${doing(doIt)}.`;
  }],
  [/^They have a helper, but clause (\S+) doesn't say if a helper may (.+) for them$/,
    (id, doIt) => `Mereka ada pembantu. Fasal ${id} tidak menyatakan sama ada pembantu boleh ${doing(doIt)} bagi pihak mereka.`],
  [/^Acts in time to (.+) before the deadline in clause (\S+)$/, (doIt, id) => `Mereka ${doing(doIt)} sebelum tarikh akhir fasal ${id}.`],
  [/^Acts after the deadline to (.+), and clause (\S+) does not cover late claims$/,
    (doIt, id) => `Mereka terlepas tarikh akhir untuk ${doing(doIt)}. Fasal ${id} tidak menerima tuntutan lewat.`],
  [/^Acts after the deadline to (.+), and clause (\S+) doesn't say what happens to late claims$/,
    (doIt, id) => `Mereka terlepas tarikh akhir untuk ${doing(doIt)}. Fasal ${id} tidak menyatakan apa yang berlaku kepada tuntutan lewat.`],
  [new RegExp(`^Can (.+?)${VIA_EN}, as clause (\\S+) allows$`), (doIt, via, id) => {
    const how = via ? ` ${VIA[via.trim()]}` : '';
    return `Mereka boleh ${doing(doIt)}${how}, seperti yang dibenarkan oleh fasal ${id}.`;
  }],
  [CONDITION_SENTENCE, (joined, id) => coverage(joined, id, 'ms') ?? `“${joined}” (fasal ${id})`],
];

/** The clause numbers of a run of recipient-list passes, when every line of a reason is one; null otherwise. */
function listedClauses(lines: string[]): string[] | null {
  const clauses = lines.map((line) => /^On the recipient list that clause (\S+) relies on$/.exec(line)?.[1]);
  return lines.length > 1 && clauses.every(Boolean) ? clauses as string[] : null;
}

export function isAppealStep(step: JourneyStep): boolean {
  return appealRoute(step) !== null;
}

/**
 * The result a player sees for a step. A list check passed only on appeal is not a pass: the citizen still has to
 * appeal and win, so it shows as unclear ("Can appeal") while the engine's verdict stays on the stored step.
 */
export function displayResult(step: JourneyStep): JourneyStepResult {
  return isAppealStep(step) ? 'unclear' : step.result;
}

/** A step's label in the officer's language; in BM the policy's own words are quoted. */
export function stepLabel(label: string, lang: Lang): string {
  return lang === 'ms' ? rewrite(label, LABELS) : label;
}

/** A source reason, word for word in the officer's language; a merged step's lines are read one by one. */
export function stepReason(text: string, lang: Lang): string {
  if (lang !== 'ms') return text;
  return text.split('\n').map((line) => rewrite(line, DETAILS)).join('. ');
}

/** The source translation, with the source label and reason preserved for older consumers. */
export function localStep(step: JourneyStep, lang: Lang): JourneyStep {
  return lang === 'ms' ? { ...step, label: stepLabel(step.label, lang), text: stepReason(step.text, lang) } : step;
}

/**
 * Plain display wording: short sentences, each naming the clause it rests on. A merged step's lines are read one by
 * one; a reason the app does not know is kept as written (and quoted in BM, as the source's own words).
 */
export function plainStepReason(text: string, lang: Lang): string {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const lists = listedClauses(lines);
  if (lists) {
    const clauses = orList(lists, lang === 'ms' ? 'dan' : 'and');
    return lang === 'ms' ? `Mereka ada dalam senarai penerima di bawah fasal ${clauses}.` : `They are on the recipient lists in clauses ${clauses}.`;
  }
  return lines.map((line) => {
    const plain = rewrite(line, lang === 'ms' ? PLAIN_MS : PLAIN_EN);
    if (plain !== line) return plain;
    if (lang === 'ms') {
      const word = rewrite(line, DETAILS);
      return word === line ? `“${line}”` : sentence(word);
    }
    return lines.length > 1 ? sentence(line) : line;
  }).join(' ');
}

/** The player-facing step: plain reason, BM label, and an appeal shown as unclear rather than passed. */
export function presentStep(step: JourneyStep, lang: Lang): JourneyStep {
  return { ...localStep(step, lang), result: displayResult(step), text: plainStepReason(step.text, lang) };
}
