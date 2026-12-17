import { stepNames } from '@constants/copy';
import { stepBadgeText } from './policyCheckFacts';
import type { TestRow } from './useTestList';
import { readableName } from '@utils/readableName';

// The Dashboard search: a row matches when every word typed appears in its name, its policy file's name, its current
// step ("Step 4 · Issues") or its status line, ignoring case. An empty search matches every row.

/** Lists the words a row can be found by. */
function searchableText(row: TestRow): string {
  const parts = [row.name, readableName(row.name)];
  if (row.facts) parts.push(row.facts.pdfName ?? '', stepBadgeText(row.facts.step), stepNames[row.facts.step], row.facts.status);
  return parts.join(' ').toLocaleLowerCase('en-GB');
}

/** Keeps the rows that match every word of the search. */
export function filterPolicyChecks(rows: TestRow[], query: string): TestRow[] {
  const words = query.toLocaleLowerCase('en-GB').split(/\s+/).filter(Boolean);
  if (words.length === 0) return rows;
  return rows.filter((row) => {
    const text = searchableText(row);
    return words.every((word) => text.includes(word));
  });
}

export function policiesByModified(rows: TestRow[]) {
  return [...rows].sort((a, b) => Date.parse(b.facts?.dashboard?.modified ?? b.createdAt) - Date.parse(a.facts?.dashboard?.modified ?? a.createdAt));
}
