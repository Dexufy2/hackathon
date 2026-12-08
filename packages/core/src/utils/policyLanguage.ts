import type { Clause } from '../types/policy.js';

// Tells which language a policy is written in, English or Bahasa Melayu, from its small common words: whichever
// language's function words occur more often wins. Malay names inside an English policy (Sumbangan Keperluan Asas,
// Anak Sarawak) carry none of these words, so they don't tip it. A tie, or a text with neither, reads as English.

export type PolicyLanguage = 'en' | 'ms';

const ENGLISH_WORDS = new Set([
  'the', 'and', 'of', 'to', 'in', 'a', 'an', 'is', 'are', 'be', 'for', 'with', 'or', 'by', 'who', 'must', 'shall', 'will',
  'their', 'this', 'that', 'from', 'on', 'not', 'as', 'at', 'may', 'any', 'each',
]);
const MALAY_WORDS = new Set([
  'yang', 'dan', 'di', 'untuk', 'dengan', 'ini', 'itu', 'adalah', 'akan', 'kepada', 'atau', 'oleh', 'tidak', 'dalam',
  'bagi', 'hendaklah', 'mesti', 'telah', 'boleh', 'daripada', 'pada', 'ke', 'serta', 'sebagai', 'jika', 'tersebut', 'ialah',
]);

/** Counts the words that are in a word list. */
function countIn(words: string[], list: Set<string>): number {
  return words.filter((word) => list.has(word)).length;
}

/** Tells whether a text is in Bahasa Melayu ('ms') or English ('en'), by which function words it uses more. */
export function detectLanguage(text: string): PolicyLanguage {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  return countIn(words, MALAY_WORDS) > countIn(words, ENGLISH_WORDS) ? 'ms' : 'en';
}

/** Tells which language a policy's clauses are written in. */
export function policyLanguage(clauses: Clause[]): PolicyLanguage {
  return detectLanguage(clauses.map((clause) => clause.text).join('\n'));
}
