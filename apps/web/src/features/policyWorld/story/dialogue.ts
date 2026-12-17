import type { Change, Lang, Outcome, PolicyVersion, StoryLine, WorldCitizen } from '../types';
import { strings } from './strings';

export interface CitizenDialogue {
  situation: string;
  lines: StoryLine[];
  reason?: string;
  otherVersion: string;
}

const outcomeLines = {
  en: {
    eligible: 'Under this policy, I qualify for aid.',
    blocked: 'Under this policy, I am blocked from receiving aid.',
    unclear: 'I still do not know if I qualify for aid under this policy.',
    not_covered: 'This policy does not cover people in my situation.',
  },
  ms: {
    eligible: 'Di bawah dasar ini, saya layak menerima bantuan.',
    blocked: 'Di bawah dasar ini, saya terhalang daripada menerima bantuan.',
    unclear: 'Saya masih belum tahu sama ada saya layak menerima bantuan di bawah dasar ini.',
    not_covered: 'Dasar ini tidak meliputi orang dalam keadaan seperti saya.',
  },
} satisfies Record<Lang, Record<Outcome, string>>;

const comparisonLines = {
  en: {
    newly_helped: 'The amendment makes me eligible for aid.',
    newly_blocked: 'The amendment leaves me blocked from receiving aid.',
    same_helped: 'I qualify for aid under both versions.',
    same_blocked: 'I face a barrier to receiving aid under both versions.',
  },
  ms: {
    newly_helped: 'Selepas dasar ini dipinda, saya layak menerima bantuan.',
    newly_blocked: 'Selepas dasar ini dipinda, saya terhalang daripada menerima bantuan.',
    same_helped: 'Saya layak menerima bantuan di bawah kedua-dua versi dasar.',
    same_blocked: 'Saya menghadapi halangan untuk menerima bantuan di bawah kedua-dua versi dasar.',
  },
} satisfies Record<Lang, Record<Exclude<Change, 'changed_other'>, string>>;

const otherOutcomes = {
  en: {
    eligible: 'I qualify for aid under {policy}.',
    blocked: 'I am blocked from receiving aid under {policy}.',
    unclear: 'I cannot tell whether I qualify for aid under {policy}.',
    not_covered: '{policy} does not cover people in my situation.',
  },
  ms: {
    eligible: 'Saya layak menerima bantuan di bawah {policy}.',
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
  const { original, amended } = citizen.outcome;
  switch (citizen.change) {
    case 'newly_helped':
      if (original !== 'eligible' && amended === 'eligible') return comparisonLines[lang].newly_helped;
      break;
    case 'newly_blocked':
      if (original !== 'blocked' && amended === 'blocked') return comparisonLines[lang].newly_blocked;
      break;
    case 'same_helped':
      if (original === 'eligible' && amended === 'eligible') return comparisonLines[lang].same_helped;
      break;
    case 'same_blocked':
      if (original === 'blocked' && amended === 'blocked') return comparisonLines[lang].same_blocked;
      break;
    case 'changed_other':
      break;
  }
  const other = version === 'original' ? 'amended' : 'original';
  const policy = lang === 'ms'
    ? (other === 'amended' ? 'dasar yang dipinda' : 'dasar asal')
    : (other === 'amended' ? 'the amended policy' : 'the original policy');
  const line = otherOutcomes[lang][citizen.outcome[other]].replace('{policy}', policy);
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export function getCitizenDialogue(citizen: WorldCitizen, version: PolicyVersion, lang: Lang): CitizenDialogue {
  const speaker = citizen.displayName;
  const reason = citizen.reason[version]?.text;
  return {
    situation: situation(citizen, lang),
    lines: [
      { speaker, text: outcomeLines[lang][citizen.outcome[version]] },
    ],
    ...(reason?.trim() ? { reason } : {}),
    otherVersion: otherVersionLine(citizen, version, lang),
  };
}

export function getDialogue(citizen: WorldCitizen, version: PolicyVersion, lang: Lang): StoryLine[] {
  const { situation: introduction, lines, reason, otherVersion } = getCitizenDialogue(citizen, version, lang);
  const speaker = citizen.displayName;
  const result = [
    { speaker, text: introduction },
    ...lines,
    { speaker, text: otherVersion },
  ];
  const clauseRef = citizen.reason[version]?.clauseRef?.trim();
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
