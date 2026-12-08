// Clause text as an officer should read it. Some policy documents hold tables, which the reading keeps as Markdown
// pipes ("| SEKOLAH | PENYALURAN | | --- | --- |"), often run onto one line. Those become one plain line per row, cells
// joined by " · ", with the "---" rule rows dropped. Every other line break becomes a space, exactly as HTML already
// shows it, so text without a table looks the same; show the result with white-space: pre-line to keep the rows.

const RULE_CELL = /^:?-{3,}:?$/;

/** Says whether a run of text holds a Markdown table, which always has a "---" rule cell between pipes. */
function hasTable(text: string): boolean {
  return /\|\s*:?-{3,}:?\s*\|/.test(text);
}

/** Turns one run of pipe-separated cells into rows: an empty cell ("| |") ends a row, rule cells are dropped. */
function tableRows(run: string): string[] {
  const rows: string[][] = [[]];
  for (const cell of run.split('|').map((part) => part.trim())) {
    if (RULE_CELL.test(cell)) continue;
    if (cell === '') {
      if ((rows.at(-1)?.length ?? 0) > 0) rows.push([]);
      continue;
    }
    rows.at(-1)?.push(cell);
  }
  return rows.filter((row) => row.length > 0).map((row) => row.join(' · '));
}

/** Writes a clause's text with any Markdown table as plain rows, one per line, and other line breaks as spaces. */
export function tidyClauseText(text: string): string {
  if (!hasTable(text)) return text.replace(/\s*\n\s*/g, ' ');
  const lines = text.split('\n');
  const out: string[] = [];
  let prose: string[] = [];
  const flushProse = () => {
    const joined = prose.join(' ').replace(/\s+/g, ' ').trim();
    if (joined) out.push(joined);
    prose = [];
  };
  for (const line of lines) {
    if (!line.includes('|')) {
      prose.push(line.trim());
      continue;
    }
    // Text before the first pipe or after the last one is prose around the table.
    const first = line.indexOf('|');
    const last = line.lastIndexOf('|');
    prose.push(line.slice(0, first).trim());
    flushProse();
    out.push(...tableRows(line.slice(first, last + 1)));
    prose.push(line.slice(last + 1).trim());
  }
  flushProse();
  return out.join('\n');
}
