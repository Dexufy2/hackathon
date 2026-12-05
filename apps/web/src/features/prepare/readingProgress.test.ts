import { describe, expect, it } from 'vitest';
import type { JobEvent } from '@domain/jobs';
import { readingProgress } from './readingProgress';

/** Builds a progress event. */
function progress(message: string): JobEvent {
  return { type: 'progress', message };
}

const FOUND_13 = progress('Found 13 clauses. Reading them now.');

describe('readingProgress', () => {
  it('says nothing before the first progress event', () => {
    expect(readingProgress([])).toBeUndefined();
  });

  it('counts the clauses read so far, since the API reads its chunks at the same time', () => {
    expect(readingProgress([FOUND_13])).toBe('Reading 13 clauses');
    // The one-clause chunk can finish before the twelve-clause chunk that started with it.
    expect(readingProgress([FOUND_13, progress('Read 1 clause.')])).toBe('Read 1 of 13 clauses');
    expect(readingProgress([FOUND_13, progress('Read 1 clause.'), progress('Read 12 clauses.')])).toBe('Read 13 of 13 clauses');
  });

  it('counts the re-read of skipped clauses on its own, never past the clauses found', () => {
    const first = [FOUND_13, progress('Read 12 clauses.'), progress('Read 1 clause.')];
    const again = progress('Reading 2 skipped clauses again.');
    expect(readingProgress([...first, again])).toBe('Reading 2 skipped clauses again.');
    expect(readingProgress([...first, again, progress('Read 2 clauses.')])).toBe('Read 2 of 2 skipped clauses');
  });

  it('writes one clause in the singular', () => {
    expect(readingProgress([progress('Found 1 clause. Reading them now.')])).toBe('Reading 1 clause');
    expect(readingProgress([progress('Found 1 clause. Reading them now.'), progress('Read 1 clause.')])).toBe('Read 1 of 1 clause');
  });

  it('shows a message it does not know as the API wrote it', () => {
    expect(readingProgress([progress('Starting the reader.')])).toBe('Starting the reader.');
  });
});
