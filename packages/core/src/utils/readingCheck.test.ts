import { describe, it, expect } from 'vitest';
import type { Clause, ClauseReading } from '../types/policy.js';
import { checkReading, verifyQuote } from './readingCheck.js';

describe('readingCheck', () => {
  it('matches quotes ignoring whitespace and case', () => {
    expect(verifyQuote('RM5,000  or BELOW', 'income RM5,000 or below.')).toBe(true);
    expect(verifyQuote('RM6,000 or below', 'income RM5,000 or below.')).toBe(false);
  });
  it('reports missing, unknown and misquoted clauses', () => {
    const clauses: Clause[] = [{ id: '1', text: 'Helps households.', page: 1 }, { id: '2', text: 'income RM5,000 or below.', page: 1 }];
    const readings: ClauseReading[] = [
      { clauseId: '1', status: 'no_rule', plainSummary: 'x', quotes: ['Helps households'], ruleIds: [] },
      { clauseId: '9', status: 'rule', plainSummary: 'x', quotes: ['made up'], ruleIds: [] },
    ];
    expect(checkReading(clauses, readings)).toEqual({ missing: ['2'], unknownIds: ['9'], badQuotes: [], isComplete: false });
  });
  it('flags a quote that is not in its clause', () => {
    const clauses: Clause[] = [{ id: '1', text: 'Helps households.', page: 1 }];
    const readings: ClauseReading[] = [{ clauseId: '1', status: 'rule', plainSummary: 'x', quotes: ['Helps nobody'], ruleIds: [] }];
    const r = checkReading(clauses, readings);
    expect(r.badQuotes).toEqual([{ clauseId: '1', quote: 'Helps nobody' }]);
    expect(r.isComplete).toBe(false);
  });
});
