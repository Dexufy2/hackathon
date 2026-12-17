import type { Lang, PolicyVersion, StoryLine, WorldCitizen, WorldData } from '../types';
import { fillText, placeholderStrings, type HudKey, type HudStrings } from './hudText';

// The one seam between the HUD and the STORY lane. The HUD reads every word through a HudStory, which has the exact
// shape of story/index.ts: strings(lang), getCitizenDialogue, getQuests and districtName. placeholderStory stands in
// until story/ is merged into feat/policy-world; then the screen passes the real module and nothing else changes.

/** What a citizen says when the officer talks to them, for one policy version. */
export interface CitizenDialogue {
  /** One sentence about their life, with no outcome in it. */
  situation: string;
  /** What they say about their result under this version. */
  lines: StoryLine[];
  /** A plain-language reason in the officer's language; the HUD falls back to the rules engine's own text. */
  reason?: string;
  /** One sentence on what changes for them under the other version, or that nothing does. */
  otherVersion: string;
}

/** One quest: its words come from STORY, its progress from the engine (GameEvents.onQuestProgress). */
export interface QuestDef {
  id: string;
  title: string;
  hint: string;
  total: number;
  citizenIds: string[];
  progress(done: number): string;
}

/** The story module as the HUD uses it. story/index.ts satisfies this as it stands. */
export interface HudStory {
  strings(lang: Lang): Readonly<Partial<Record<HudKey, string>>>;
  getCitizenDialogue(citizen: WorldCitizen, version: PolicyVersion, lang: Lang): CitizenDialogue;
  getQuests(world: WorldData, lang: Lang): QuestDef[];
  districtName(world: WorldData, district: string, lang: Lang): string;
}

/** A lookup that fills placeholders, taking STORY's words first and the placeholder table for any key it lacks. */
export type HudTranslate = (key: HudKey, vars?: Record<string, string | number>) => string;

/** Builds the HUD's word lookup for one language. */
export function makeTranslate(story: HudStory, lang: Lang): HudTranslate {
  const words: HudStrings = { ...placeholderStrings[lang], ...definedOnly(story.strings(lang)) };
  return (key, vars) => fillText(words[key], vars);
}

/** Drops keys whose value is missing or blank, so a gap in STORY's table never blanks a HUD label. */
function definedOnly(table: Readonly<Partial<Record<HudKey, string>>>): Partial<HudStrings> {
  const out: Partial<HudStrings> = {};
  for (const [key, value] of Object.entries(table) as [HudKey, string | undefined][]) {
    if (typeof value === 'string' && value.trim()) out[key] = value;
  }
  return out;
}

// ---- Placeholder story: plain, deterministic, replaced by story/ ----

const placeholderLines: Record<Lang, Record<WorldCitizen['outcome']['original'], string>> = {
  en: {
    eligible: 'Under this policy, I can claim the aid.',
    blocked: 'Under this policy, I am blocked from the aid.',
    unclear: 'I still do not know if I can claim under this policy.',
    not_covered: 'This policy does not cover people like me.',
  },
  ms: {
    eligible: 'Di bawah polisi ini, saya layak menuntut bantuan.',
    blocked: 'Di bawah polisi ini, saya tersekat daripada bantuan.',
    unclear: 'Saya masih tidak tahu sama ada saya layak di bawah polisi ini.',
    not_covered: 'Polisi ini tidak meliputi orang seperti saya.',
  },
};

/** The placeholder STORY module, used until story/ lands on the integration branch. */
export const placeholderStory: HudStory = {
  strings: (lang) => placeholderStrings[lang],
  getCitizenDialogue(citizen, version, lang) {
    const other: PolicyVersion = version === 'original' ? 'amended' : 'original';
    const same = citizen.outcome[other] === citizen.outcome[version];
    const words = placeholderStrings[lang];
    const otherName = (other === 'original' ? words['dialogue.underOriginal'] : words['dialogue.underAmended']);
    const situation = lang === 'ms'
      ? `${citizen.age === null ? 'Seorang penduduk' : `Berumur ${citizen.age} tahun`} di ${citizen.district}.`
      : `${citizen.age === null ? 'A resident' : `${citizen.age} years old`}, living in ${citizen.district}.`;
    const otherVersion = same
      ? (lang === 'ms' ? `${otherName}, keputusan saya sama.` : `${otherName}, my result is the same.`)
      : `${otherName}: ${words[`outcome.${citizen.outcome[other]}` as const].toLowerCase()}.`;
    return {
      situation,
      lines: [{ speaker: citizen.displayName, text: placeholderLines[lang][citizen.outcome[version]] }],
      otherVersion,
    };
  },
  getQuests(world, lang) {
    const leftOut = world.citizens.filter((c) => c.outcome.original !== 'eligible').map((c) => c.id);
    const hurt = world.hasAmendment ? world.citizens.filter((c) => c.change === 'newly_blocked').map((c) => c.id) : [];
    const ms = lang === 'ms';
    const quest = (id: string, title: string, hint: string, total: number, citizenIds: string[]): QuestDef => ({
      id, title, hint, total, citizenIds,
      progress: (done) => fillText(placeholderStrings[lang]['quests.progress'], { done: Math.min(done, total), total }),
    });
    return [
      quest('left_out', ms ? 'Temui 3 orang yang tercicir di bawah polisi asal' : 'Find 3 people the original policy leaves out',
        ms ? 'Berbual dengan penduduk yang tidak layak di bawah polisi asal.' : 'Talk to people who cannot claim under the original policy.',
        Math.min(3, leftOut.length), leftOut),
      quest('amendment_hurts', ms ? 'Temui orang yang terjejas oleh pindaan' : 'Find the person the amendment hurts',
        ms ? 'Cari penanda merah bentuk berlian.' : 'Look for the red diamond marker.',
        Math.min(1, hurt.length), hurt),
      quest('visit_aid_office', ms ? 'Lawati pejabat bantuan' : 'Visit the aid office',
        ms ? 'Pergi ke pintu masuk pejabat bantuan.' : 'Go to the aid office entrance.', 1, []),
    ];
  },
  districtName: (_world, district) => district,
};
