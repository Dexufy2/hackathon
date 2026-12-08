import type { Channel, Clause, PolicyRule } from '../types/policy.js';
import { verifyQuote } from './readingCheck.js';
import type { RuleOfKind } from './rulesEngine.js';

// The channel-evidence guard. A step rule the AI read may list only the ways its own words name, so a misread
// channel never opens or closes a route: "agent" needs words about acting for someone, "counter" a counter, office or
// in-person visit, "app" an app, mobile or online service or wallet ("application" is the claim form, not an app). A
// quote that only sets a deadline is never a step: it is dropped when its clause already has a deadline rule, and
// otherwise asked about. Words are matched whole, in English and Bahasa Melayu. Phone is not in the guard's list, so a
// phone channel is kept as read. When the clause text is given, the numbered item that holds the quote counts too, so
// a route an amendment adds in a later sentence of that item is kept, while a channel named only in another item is not.

type Step = RuleOfKind<'step'>;
type CheckedChannel = Exclude<Channel, 'phone'>;

/** The rules the guard kept, and the steps it dropped because their words name no way to do them. */
export interface GuardedSteps { rules: PolicyRule[]; unrouted: Step[] }

const CHANNEL_WORDS: Record<CheckedChannel, RegExp> = {
  agent: /\b(?:behalf|representatives?|prox(?:y|ies)|agents?|next of kin|nominees?|guardians?|bagi pihak|wakil|waris|proksi|ejen|penama)\b/i,
  // Phrases, not bare "office", "centre", "pejabat" or "pusat": "Kerajaan Pusat" is the Federal Government, not a counter.
  counter: /\b(?:counters?|branch(?:es)?|in[ -]person|kiosks?|kaunter|cawangan|bersemuka|hadir sendiri|di pejabat|pusat khidmat|at (?:the |a |an |any )?(?:[\w-]+ ){0,4}(?:offices?|centres?|centers?))\b/i,
  app: /\b(?:apps?|mobile|online|portal|digital|wallets?|e-wallets?|website|internet|aplikasi|dalam talian|atas talian|dompet)\b/i,
};

const DEADLINE_WORDS = /\b(?:deadline|before|no later than|within \S+ (?:working |calendar )?(?:days?|weeks?|months?)|expir(?:y|es|ed)|cut-?off|closing date|tarikh akhir|tarikh tutup|sebelum|dalam tempoh|tamat)\b/i;

/** Tells whether a text names a channel; phone is always taken as named. */
export function namesChannel(channel: Channel, text: string): boolean {
  return channel === 'phone' || CHANNEL_WORDS[channel].test(text);
}

// Phone has no guard (a phone channel is kept as read), but its words still show a quote is more than a deadline.
const PHONE_WORDS = /\b(?:call|calls|calling|hotline|telephone|phone|talian|telefon|hubungi)\b/i;

/** Tells whether a text only sets a deadline: it has deadline words and names no channel at all, phone included. */
export function isDeadlineOnly(text: string): boolean {
  return DEADLINE_WORDS.test(text) && ![...Object.values(CHANNEL_WORDS), PHONE_WORDS].some((words) => words.test(text));
}

// A numbered item starts a line: "1.", "1)", "4.1", "4.1." or "(1)". Indented and lettered lines stay in their item.
const ITEM_START = /^(?:\d{1,2}(?:\.\d{1,2})*[.)]|\d{1,2}(?:\.\d{1,2})+|\(\d{1,2}\))\s/;

/** Splits a clause's text into its numbered items, each with the wrapped, indented and lettered lines under it. */
function clauseItems(text: string): string[] {
  const items: string[] = [];
  for (const line of text.split('\n')) {
    if (items.length === 0 || ITEM_START.test(line)) items.push(line);
    else items[items.length - 1] += `\n${line}`;
  }
  return items;
}

/** The numbered item of a clause's text that holds a quote, or the whole text when the quote sits in no single item. */
export function quotedItem(quote: string, clauseText: string): string {
  return clauseItems(clauseText).find((item) => verifyQuote(quote, item)) ?? clauseText;
}

/** Keeps the channels the evidence names; "someone may act for them" also needs words about acting for someone. */
function keepNamed(step: Step, evidence: string): Step {
  const channels = step.channels.filter((channel) => namesChannel(channel, evidence));
  const proxyAllowed = step.proxyAllowed === true && !namesChannel('agent', evidence) ? 'unknown' : step.proxyAllowed;
  return { ...step, channels, proxyAllowed };
}

/** Lists the clauses that already have a deadline rule, where a deadline-only step adds nothing. */
function timedClauses(rules: PolicyRule[]): Set<string> {
  return new Set(rules.filter((rule) => rule.kind === 'deadline').map((rule) => rule.clauseId));
}

/** Checks every step against its quote and any extra evidence: a deadline-only step is dropped when its clause has a
 * deadline rule, channels named neither there nor in the quote's item of the given clauses are removed, and a step left
 * with no channel is listed so its clause can be asked about. */
export function guardStepChannels(rules: PolicyRule[], extra: (step: Step) => string = () => '', clauses: Clause[] = []): GuardedSteps {
  const kept: PolicyRule[] = [];
  const unrouted: Step[] = [];
  const timed = timedClauses(rules);
  const texts = new Map(clauses.map((clause) => [clause.id, clause.text]));
  for (const rule of rules) {
    if (rule.kind !== 'step') {
      kept.push(rule);
      continue;
    }
    const evidence = `${rule.quote}\n${extra(rule)}`;
    if (isDeadlineOnly(evidence) && timed.has(rule.clauseId) && !rule.channels.includes('phone')) continue;
    const step = keepNamed(rule, `${evidence}\n${quotedItem(rule.quote, texts.get(rule.clauseId) ?? '')}`);
    if (step.channels.length > 0) kept.push(step);
    else unrouted.push(rule);
  }
  return { rules: kept, unrouted };
}
