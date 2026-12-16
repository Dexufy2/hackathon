import { describe, expect, it } from 'vitest';
import { diffWords } from './wordDiff';

describe('diffWords', () => {
  it('marks the words added between two wordings', () => {
    const parts = diffWords(
      'Recipients must acknowledge at an authorised counter.',
      'Recipients must acknowledge through the app or at an authorised counter.',
    );
    expect(parts).toEqual([
      { kind: 'same', text: 'Recipients must acknowledge' },
      { kind: 'added', text: 'through the app or' },
      { kind: 'same', text: 'at an authorised counter.' },
    ]);
  });

  it('marks removed words before the words that replace them', () => {
    expect(diffWords('acknowledge once in the app.', 'acknowledge once at a counter.')).toEqual([
      { kind: 'same', text: 'acknowledge once' },
      { kind: 'removed', text: 'in the app.' },
      { kind: 'added', text: 'at a counter.' },
    ]);
  });

  it('gives one unchanged part when nothing changed, and ignores spacing', () => {
    expect(diffWords('No one  may act.', 'No one may act.')).toEqual([{ kind: 'same', text: 'No one may act.' }]);
  });

  it('copes with an empty wording on either side', () => {
    expect(diffWords('', 'New words.')).toEqual([{ kind: 'added', text: 'New words.' }]);
    expect(diffWords('Old words.', '')).toEqual([{ kind: 'removed', text: 'Old words.' }]);
  });
});

describe('diffWords with line breaks', () => {
  it('keeps a line break as a word of its own, so a table row stays on its line', () => {
    expect(diffWords('Rates:\nSingle – RM300', 'Rates:\nSingle – RM400')).toEqual([
      { kind: 'same', text: 'Rates: \n Single –' },
      { kind: 'removed', text: 'RM300' },
      { kind: 'added', text: 'RM400' },
    ]);
  });
});
