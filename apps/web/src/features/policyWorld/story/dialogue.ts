import { journeyOf, walkLength } from '../engine';
import type { JourneyStep, Lang, Outcome, PolicyVersion, StoryLine, WorldCitizen } from '../types';
import { firstName, youngMarriedHousehold } from '../ui/citizenFacts';
import { isAppealStep } from '../ui/stepText';
import { strings } from './strings';

export interface CitizenDialogue {
  situation: string;
  lines: StoryLine[];
  reason?: string;
  /** The clause that decides the outcome, the one the reason names. */
  clauseRef?: string;
  otherVersion: string;
}

const otherOutcomes = {
  en: {
    eligible: 'I can claim aid under {policy}.',
    blocked: 'I am blocked from receiving aid under {policy}.',
    unclear: 'I cannot tell whether I can claim aid under {policy}.',
    not_covered: '{policy} does not cover people in my situation.',
  },
  ms: {
    eligible: 'Saya boleh menuntut bantuan di bawah {policy}.',
    blocked: 'Saya terhalang daripada menerima bantuan di bawah {policy}.',
    unclear: 'Saya belum tahu sama ada saya layak menerima bantuan di bawah {policy}.',
    not_covered: '{policy} tidak meliputi orang dalam keadaan seperti saya.',
  },
} satisfies Record<Lang, Record<Outcome, string>>;

const welcome = {
  en: 'Thank you for stopping to hear my story.',
  ms: 'Terima kasih kerana sudi mendengar cerita saya.',
} satisfies Record<Lang, string>;

function situation(citizen: WorldCitizen, lang: Lang): string {
  const { age } = citizen;
  const income = citizen.traits.householdIncome;
  const knownAge = typeof age === 'number' && Number.isFinite(age) && age >= 0;
  const amount = typeof income === 'number' && Number.isFinite(income) && income >= 0
    ? `RM${new Intl.NumberFormat(lang === 'ms' ? 'ms-MY' : 'en-MY').format(income)}`
    : null;

  if (lang === 'ms') {
    if (knownAge && amount) return `Saya berumur ${age} tahun dan pendapatan isi rumah saya ialah ${amount} sebulan.`;
    if (knownAge) return `Saya berumur ${age} tahun.`;
    if (amount) return `Pendapatan isi rumah saya ialah ${amount} sebulan.`;
  } else {
    if (knownAge && amount) return `I am ${age}, and my household income is ${amount} a month.`;
    if (knownAge) return `I am ${age} years old.`;
    if (amount) return `My household income is ${amount} a month.`;
  }
  return welcome[lang];
}

function otherVersionLine(citizen: WorldCitizen, version: PolicyVersion, lang: Lang): string {
  const other = version === 'original' ? 'amended' : 'original';
  if (citizen.outcome[version] === citizen.outcome[other]) return '';
  const policy = lang === 'ms'
    ? (other === 'amended' ? 'dasar yang dipinda' : 'dasar asal')
    : (other === 'amended' ? 'the amended policy' : 'the original policy');
  const line = otherOutcomes[lang][citizen.outcome[other]].replace('{policy}', policy);
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/**
 * The step that decides a citizen's outcome under one version, from the walk the town plays: the stop that blocks
 * them, the first check that is unclear, or the appeal a claim rests on. Null for a sure claim, which the builder's
 * reason explains (the clause that covers them, or the clause the amendment changed for them).
 */
function decidingStep(citizen: WorldCitizen, version: PolicyVersion): JourneyStep | null {
  const journey = journeyOf(citizen, version);
  const reached = journey.steps.slice(0, walkLength(journey));
  switch (journey.outcome) {
    case 'blocked':
    case 'not_covered':
      return reached.find((step) => step.result === 'blocked') ?? null;
    case 'unclear':
      return reached.find((step) => step.result === 'unclear') ?? reached.find(isAppealStep) ?? null;
    case 'eligible':
      return reached.find(isAppealStep) ?? null;
  }
}

/** The reason and the clause that decide a citizen's outcome under one version, both from the same step. */
function decidingReason(citizen: WorldCitizen, version: PolicyVersion): { text?: string; clauseRef?: string } {
  const step = decidingStep(citizen, version);
  const source = step ? { text: step.text, clauseRef: step.clauseRef } : citizen.reason[version];
  const text = source?.text?.trim();
  const clauseRef = source?.clauseRef?.trim();
  return { ...(text ? { text } : {}), ...(clauseRef ? { clauseRef } : {}) };
}

export function getCitizenDialogue(citizen: WorldCitizen, version: PolicyVersion, lang: Lang): CitizenDialogue {
  const { text: reason, clauseRef } = decidingReason(citizen, version);
  const note = youngMarriedHousehold(citizen, lang);
  return {
    situation: situation(citizen, lang),
    lines: note ? [{ speaker: firstName(citizen.displayName), text: note }] : [],
    ...(reason ? { reason } : {}),
    ...(clauseRef ? { clauseRef } : {}),
    otherVersion: otherVersionLine(citizen, version, lang),
  };
}

export function getDialogue(citizen: WorldCitizen, version: PolicyVersion, lang: Lang): StoryLine[] {
  const { situation: introduction, lines, reason, clauseRef, otherVersion } = getCitizenDialogue(citizen, version, lang);
  const speaker = citizen.displayName;
  const result = [
    { speaker, text: introduction },
    ...lines,
    ...(otherVersion ? [{ speaker: firstName(speaker), text: otherVersion }] : []),
  ];
  // Keep source content as text data. Render both fields through a plain text sink.
  if (reason || clauseRef) {
    const copy = strings(lang);
    const clause = clauseRef ? copy['dialogue.clause'].replace('{ref}', () => clauseRef) : null;
    result.push({
      speaker: reason && clause ? clause : copy['dialogue.why'],
      text: reason ?? clause ?? '',
    });
  }
  return result;
}
