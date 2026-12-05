import { describe, it, expect } from 'vitest';
import { splitClauses } from './clauseSplitter.js';

describe('splitClauses', () => {
  it('splits numbered clauses and keeps page numbers', () => {
    const pages = ['SKAS 2026\n1. Purpose of aid\nHelps households.\n2. Category 1 household', 'income RM5,000 or below.\n2.1 Children must be unmarried.\n(a) aged 18 or below'];
    const c = splitClauses(pages);
    expect(c.map(x => x.id)).toEqual(['1', '2', '2.1']);
    expect(c[1]?.text).toContain('income RM5,000 or below.');
    expect(c[1]?.page).toBe(1);
    expect(c[2]?.text).toContain('(a) aged 18 or below');
  });
  it('reads Malay clause words', () => {
    expect(splitClauses(['Fasal 3 Syarat kelayakan\nPendapatan isi rumah']).map(c => c.id)).toEqual(['3']);
  });
  it('falls back to paragraphs when nothing is numbered', () => {
    expect(splitClauses(['First para.\n\nSecond para.']).map(c => c.id)).toEqual(['P1', 'P2']);
  });
  it('keeps text before the first clause as its heading', () => {
    expect(splitClauses(['SKAS 2026\n1. Purpose'])[0]?.heading).toBe('SKAS 2026');
  });
  it('ignores body lines that start with a number out of sequence', () => {
    const c = splitClauses(['1. Purpose\n2. Payment is in phases:\n10 March, 15 May and 2026 in total.\n3. To claim']);
    expect(c.map(x => x.id)).toEqual(['1', '2', '3']);
    const d = splitClauses(['1. Purpose\n2026 was the year.\n2. Next']);
    expect(d.map(x => x.id)).toEqual(['1', '2']);
    expect(d[0]?.text).toContain('2026 was the year.');
  });
  it('keeps a clause that follows a small numbering gap', () => {
    expect(splitClauses(['1. A\n2. B\n4. D']).map(x => x.id)).toEqual(['1', '2', '4']);
  });
  it('starts at clause 2 or 3 when earlier clauses are missing', () => {
    expect(splitClauses(['3. Third\ntext\n4. Fourth']).map(x => x.id)).toEqual(['3', '4']);
  });
  it('does not start on a year or date at the top', () => {
    expect(splitClauses(['2026 was a hard year\n10 March payment\n\nMore text']).map(x => x.id)).toEqual(['P1', 'P2']);
  });
});
