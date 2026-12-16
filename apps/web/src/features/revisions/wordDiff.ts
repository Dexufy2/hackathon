// A word-by-word comparison of two wordings of a clause, for the inline clause diffs on Refine and Results. It finds the
// longest run of words both wordings share (a longest common subsequence) and marks the rest as removed or added.
// Spacing is not compared: words are joined back with single spaces. A line break is kept as a word of its own ("\n"),
// so a table row tidied onto its own line (tidyClauseText) stays on it; draw the parts with white-space: pre-line.
// Clauses are at most 4,000 characters, so the plain table is fast enough.

export interface DiffPart { kind: 'same' | 'removed' | 'added'; text: string }

/** Splits a wording into its words, dropping the spacing between them but keeping each line break as a word. */
function wordsOf(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').replace(/[^\S\n]*\n\s*/g, ' \n ').split(/[^\S\n]+/).filter((word) => word !== '');
}

/** Reads one cell of the table, 0 past its edge. */
function cell(table: number[][], i: number, j: number): number {
  return table[i]?.[j] ?? 0;
}

/** Builds the table of shared-word run lengths: cell [i][j] is the longest shared run of before[i..] and after[j..]. */
function sharedRuns(before: string[], after: string[]): number[][] {
  const table = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i -= 1) {
    const row = table[i] ?? [];
    for (let j = after.length - 1; j >= 0; j -= 1) {
      row[j] = before[i] === after[j] ? cell(table, i + 1, j + 1) + 1 : Math.max(cell(table, i + 1, j), cell(table, i, j + 1));
    }
  }
  return table;
}

/** Adds one word to the parts, joining it to the last part when that part is of the same kind. */
function pushWord(parts: DiffPart[], kind: DiffPart['kind'], word: string): void {
  const last = parts.at(-1);
  if (last?.kind === kind) last.text = `${last.text} ${word}`;
  else parts.push({ kind, text: word });
}

/** Compares two wordings word by word; removed words come before the words that replace them. */
export function diffWords(beforeText: string, afterText: string): DiffPart[] {
  const before = wordsOf(beforeText);
  const after = wordsOf(afterText);
  const table = sharedRuns(before, after);
  const parts: DiffPart[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    const removed = before[i];
    const added = after[j];
    if (removed !== undefined && removed === added) {
      pushWord(parts, 'same', removed);
      i += 1;
      j += 1;
    } else if (removed !== undefined && (added === undefined || cell(table, i + 1, j) >= cell(table, i, j + 1))) {
      pushWord(parts, 'removed', removed);
      i += 1;
    } else {
      pushWord(parts, 'added', added ?? '');
      j += 1;
    }
  }
  return parts;
}
