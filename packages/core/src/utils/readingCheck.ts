import type { Clause, ClauseId, ClauseReading } from '../types/policy.js';

export type ReadingCheck = {
  missing: ClauseId[];
  unknownIds: ClauseId[];
  badQuotes: { clauseId: ClauseId; quote: string }[];
  isComplete: boolean;
};

/** Lowercases text, writes curly quotes and long dashes as plain ones, and collapses runs of whitespace into single
 * spaces: a PDF's “K” and the AI's "K" are the same words. */
function normalise(text: string): string {
  return text.toLowerCase().replace(/[\u201C\u201D\u201E\u2033]/g, '"').replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
}

/** Tells whether a quote appears in the source, ignoring case and whitespace. */
export function verifyQuote(quote: string, source: string): boolean {
  return normalise(source).includes(normalise(quote));
}

/** Lists the quotes of one reading that are not found in its clause. */
function findBadQuotes(reading: ClauseReading, clause: Clause): { clauseId: ClauseId; quote: string }[] {
  return reading.quotes
    .filter(quote => !verifyQuote(quote, clause.text))
    .map(quote => ({ clauseId: reading.clauseId, quote }));
}

/** Checks that every clause was answered, no clause was invented, and every quote is exact. */
export function checkReading(clauses: Clause[], readings: ClauseReading[]): ReadingCheck {
  const byId = new Map(clauses.map(clause => [clause.id, clause]));
  const answered = new Set(readings.map(reading => reading.clauseId));
  const missing = clauses.filter(clause => !answered.has(clause.id)).map(clause => clause.id);
  const unknownIds = readings.filter(reading => !byId.has(reading.clauseId)).map(reading => reading.clauseId);
  const badQuotes = readings.flatMap(reading => {
    const clause = byId.get(reading.clauseId);
    return clause ? findBadQuotes(reading, clause) : [];
  });
  const isComplete = missing.length === 0 && unknownIds.length === 0 && badQuotes.length === 0;
  return { missing, unknownIds, badQuotes, isComplete };
}
