import type { Lang, PolicyVersion, StoryLine, WorldCitizen, WorldData } from '../types';
import { fillText, placeholderStrings, type HudKey, type HudStrings } from './hudText';

// The one seam between the HUD and the STORY lane. The HUD reads every word through a HudStory, which has the exact
// shape of story/index.ts: strings(lang), getCitizenDialogue, getQuests and districtName. Any word STORY has not
// written yet falls back to the placeholder table in hudText.ts, so the HUD never shows a raw key.

/** What a citizen says when the officer talks to them, for one policy version. */
export interface CitizenDialogue {
  /** One sentence about their life, with no outcome in it. */
  situation: string;
  /** What they say about their result under this version. */
  lines: StoryLine[];
  /** A plain-language reason in the officer's language; the HUD falls back to the rules engine's own text. */
  reason?: string;
  /** The clause that decides their outcome under this version, the same clause the reason names; absent when none. */
  clauseRef?: string;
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
  /** Where one citizen lives: their own neighbourhood and real district, distinct for every citizen in the town. */
  citizenArea(world: WorldData, citizen: WorldCitizen, lang: Lang): string;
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
