import { reportExactMs, reportPatternsMs, situationLevelsMs, situationWordsMs } from '@constants/reportTextMs';

// Puts one piece of the API's English report text in Bahasa Malaysia, from the tables in constants/reportTextMs.ts: a
// whole string by its entry, a "; " list whose every item has one, a situation no test person reached, or else each
// known sentence inside it. Figures are never rebuilt: a pattern keeps the digits it matched, so every number on the
// Bahasa Malaysia report is the English report's number. Text no table knows (the policy's own words) stays as it is.

const SITUATION = /^Someone who (.+)\.$/;
const LIVES_IN = /^lives in (.+)$/;

/** One level of a situation in Bahasa Malaysia, or undefined when the table doesn't know it. */
function situationLevel(level: string): string | undefined {
  const state = LIVES_IN.exec(level)?.[1];
  return state ? situationWordsMs.livesIn(state) : situationLevelsMs[level];
}

/** "Someone who earns exactly the limit and can't reach a counter." in Bahasa Malaysia, or undefined. */
function situationMs(text: string): string | undefined {
  const levels = SITUATION.exec(text)?.[1]?.split(' and ');
  if (levels?.length !== 2) return undefined;
  const [first, second] = levels.map(situationLevel);
  return first && second ? situationWordsMs.sentence(first, second) : undefined;
}

/** A "; " list, such as a version's changes or a test person's facts, when every item is a whole string in the table. */
function listMs(text: string): string | undefined {
  const items = text.split('; ');
  if (items.length < 2) return undefined;
  const malay = items.map((item) => reportExactMs[item]);
  return malay.every((item) => item !== undefined) ? malay.join('; ') : undefined;
}

/** Puts one heading, cell, paragraph or line of the report in Bahasa Malaysia, keeping every figure as it is. */
export function toMalay(text: string): string {
  const trimmed = text.trim();
  const whole = reportExactMs[trimmed] ?? situationMs(trimmed) ?? listMs(trimmed);
  if (whole !== undefined) return whole;
  return reportPatternsMs.reduce((current, { find, to }) => current.replace(find, to), text);
}
