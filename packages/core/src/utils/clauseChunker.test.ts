import { describe, it, expect } from 'vitest';
import type { Clause } from '../types/policy.js';
import {
  estimateTokens,
  estimateClauseTokens,
  chunkClauses,
  splitChunkInHalf,
} from './clauseChunker.js';

function makeClause(id: string, charLength: number, page = 1): Clause {
  return {
    id,
    page,
    text: 'a'.repeat(charLength),
  };
}

describe('estimateTokens', () => {
  it('returns 0 for empty text and ceil(length / 4) otherwise', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('a')).toBe(1);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
    expect(estimateTokens('x'.repeat(100))).toBe(25);
  });
});

describe('estimateClauseTokens', () => {
  it('matches the formatted clause prompt estimate plus overhead', () => {
    const clause: Clause = { id: '2.1', page: 3, text: 'Household income must be RM5,000 or below.' };
    const formatted = `Clause ${clause.id} (page ${clause.page}):\n${clause.text}`;
    expect(estimateClauseTokens(clause)).toBe(estimateTokens(formatted) + 8);
  });
});

describe('chunkClauses', () => {
  it('returns an empty array for empty input', () => {
    expect(chunkClauses([])).toEqual([]);
  });

  it('returns a single chunk for short policies within maxTokens', () => {
    const clauses = [makeClause('1', 200, 1), makeClause('2', 200, 1), makeClause('3', 200, 2)];
    const chunks = chunkClauses(clauses);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toEqual(clauses);
  });

  it('splits a 50-page-scale policy into token-budgeted chunks and breaks cleanly at section boundaries', () => {
    // Build ~50 pages worth of clauses (~3 clauses/page, ~600 chars each => ~160 tokens/clause => ~24,000 tokens total).
    const clauses: Clause[] = [];
    for (let sec = 1; sec <= 10; sec += 1) {
      clauses.push(makeClause(`Bahagian ${sec}`, 600, (sec - 1) * 5 + 1));
      for (let sub = 1; sub <= 14; sub += 1) {
        const page = (sec - 1) * 5 + Math.ceil(sub / 3);
        clauses.push(makeClause(`${sec}.${sub}`, 600, page));
      }
    }

    const chunks = chunkClauses(clauses);
    expect(chunks.length).toBeGreaterThan(5);
    expect(chunks.flat().map(c => c.id)).toEqual(clauses.map(c => c.id));

    for (let i = 0; i < chunks.length; i += 1) {
      const chunkTokens = chunks[i]!.reduce((sum, c) => sum + estimateClauseTokens(c), 0);
      expect(chunkTokens).toBeLessThanOrEqual(3500);
      if (i < chunks.length - 1) {
        expect(chunkTokens).toBeGreaterThanOrEqual(2000);
      }
    }

    // Because each section is ~2,400 tokens (15 * ~160), once softMin (2500) is reached or maxTokens approaches,
    // major section boundaries like Bahagian N should start new chunks cleanly.
    const bahagianStartChunks = chunks.filter(ch => ch[0]!.id.startsWith('Bahagian '));
    expect(bahagianStartChunks.length).toBeGreaterThanOrEqual(2);
  });

  it('breaks at softMinTokens on a major section boundary rather than waiting for maxTokens', () => {
    // Create clauses of ~1,000 tokens each (~3,900 chars + overhead), total > 3500 so single-pass does not apply.
    const c1 = makeClause('1', 3900, 1);
    const c1_1 = makeClause('1.1', 3900, 1);
    const c1_2 = makeClause('1.2', 2400, 2); // ~615 tokens -> cumulative ~2,600 >= softMin(2500)
    const c2 = makeClause('Bahagian B', 1200, 2); // major section -> should start new chunk even though 2600+315 < 3500
    const c2_1 = makeClause('2.1', 3900, 2); // pushes total > maxTokens(3500)

    const chunks = chunkClauses([c1, c1_1, c1_2, c2, c2_1]);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]!.map(c => c.id)).toEqual(['1', '1.1', '1.2']);
    expect(chunks[1]!.map(c => c.id)).toEqual(['Bahagian B', '2.1']);
  });

  it('isolates an oversized single clause in its own chunk without splitting it', () => {
    const small1 = makeClause('1', 400, 1);
    const hugeTable = makeClause('Jadual 1', 16000, 2); // ~4,015 tokens > maxTokens (3500)
    const small2 = makeClause('2', 400, 3);

    const chunks = chunkClauses([small1, hugeTable, small2]);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]!.map(c => c.id)).toEqual(['1']);
    expect(chunks[1]!.map(c => c.id)).toEqual(['Jadual 1']);
    expect(chunks[2]!.map(c => c.id)).toEqual(['2']);
  });
});

describe('splitChunkInHalf', () => {
  it('returns null when chunk has fewer than 2 clauses', () => {
    expect(splitChunkInHalf([])).toBeNull();
    expect(splitChunkInHalf([makeClause('1', 500)])).toBeNull();
  });

  it('splits a 2-clause chunk into two single-clause halves', () => {
    const c1 = makeClause('1', 400);
    const c2 = makeClause('2', 400);
    expect(splitChunkInHalf([c1, c2])).toEqual([[c1], [c2]]);
  });

  it('balances uneven clause lengths by token count', () => {
    // c1: ~100 tokens, c2: ~100 tokens, c3: ~100 tokens, c4: ~350 tokens
    // Best split is [c1, c2, c3] (~300 tokens) vs [c4] (~350 tokens) -> diff ~50
    const c1 = makeClause('1', 350);
    const c2 = makeClause('2', 350);
    const c3 = makeClause('3', 350);
    const c4 = makeClause('4', 1350);

    const result = splitChunkInHalf([c1, c2, c3, c4]);
    expect(result).not.toBeNull();
    const [left, right] = result!;
    expect(left.map(c => c.id)).toEqual(['1', '2', '3']);
    expect(right.map(c => c.id)).toEqual(['4']);
  });
});
