import type { JourneyStep } from '../types/journey.js';
import { isNounStep } from './journeyDetails.js';

// Saved projects keep the words their run wrote, and older runs wrote a few templates that read badly when the policy
// reader named a step with a noun ("How to verification") or a verb where a noun was expected ("No way to complete
// distribute assistance without an agent"), or listed a case as code labels ("Clause 4 can't decide this case: can't
// reach a counter, acts after the deadline"). These turn those saved words into plain sentences at display time. Words
// already in the current form pass through unchanged, so a screen can call them on every title and step.

/** Escapes text for use inside a regular expression. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A case label from describeCitizen, as it reads after "someone who". Labels not listed here are kept as they are. */
const CASE_WORDS: Record<string, string> = {
  "can't use the app": "can't use the app",
  'app access unknown': 'may not be able to use the app',
  "can't reach a counter": "can't reach a counter",
  'has someone who can help': 'has someone who can help',
  'not on the recipient list': "isn't on the recipient list",
  'acts after the deadline': 'acts after the deadline',
};

/** Joins phrases as "a", "a and b" or "a, b and c". */
function joinPhrases(phrases: string[]): string {
  if (phrases.length < 2) return phrases.join('');
  return `${phrases.slice(0, -1).join(', ')} and ${phrases.at(-1)}`;
}

/**
 * An issue title as a plain sentence. "No way to complete distribute assistance without an agent" reads "No way to
 * distribute assistance without an agent"; "Clause 4 can't decide this case: can't reach a counter, acts after the
 * deadline" reads "Clause 4 can't decide for someone who can't reach a counter and acts after the deadline".
 */
export function readableIssueTitle(title: string): string {
  const noWay = /^No way to complete (.+?) without (.+)$/.exec(title);
  if (noWay?.[1] && noWay[2] && !isNounStep(noWay[1])) return `No way to ${noWay[1]} without ${noWay[2]}`;
  const undecided = /^(Clause \S+) can't decide this case: (.+)$/.exec(title);
  if (undecided?.[1] && undecided[2]) {
    const phrases = undecided[2].split(/,\s*/).map((label) => CASE_WORDS[label.trim().toLowerCase()] ?? label.trim());
    return `${undecided[1]} can't decide for someone who ${joinPhrases(phrases)}`;
  }
  return title;
}

/**
 * A journey step's label and detail as plain sentences. A step a run named with a noun, saved as "How to
 * verification" with "Can verification in the app", reads "Verification" with "Can complete verification in the app".
 */
export function readableJourneyStep<T extends Pick<JourneyStep, 'label' | 'detail'>>(step: T): T {
  const how = /^How to (.+)$/.exec(step.label);
  const deadline = /^Deadline to (.+)$/.exec(step.label);
  const name = how?.[1] ?? deadline?.[1];
  if (!name || !isNounStep(name)) return step;
  const label = how ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : `Deadline for ${name}`;
  const detail = step.detail.replace(new RegExp(`\\b(Can|to|may) ${escapeRegExp(name)}\\b`, 'g'), `$1 complete ${name}`);
  return { ...step, label, detail };
}
