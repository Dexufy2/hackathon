import { describe, expect, it } from 'vitest';
import type { JobEvent } from '@domain/jobs';
import { readingProgress } from './readingProgress';

/** Builds a progress event. */
function progress(message: string): JobEvent {
  return { type: 'progress', message };
}

describe('readingProgress', () => {
  it('says nothing before the first progress event', () => {
    expect(readingProgress([])).toBeUndefined();
  });

  it('names the clauses being read now, 12 at a time, from the API\'s own counts', () => {
    expect(readingProgress([progress('Found 13 clauses. Reading them now.')])).toBe('Reading clauses 1 to 12');
    expect(readingProgress([progress('Found 13 clauses. Reading them now.'), progress('Read 12 clauses.')])).toBe('Reading clauses 13 to 13');
    expect(readingProgress([progress('Found 30 clauses. Reading them now.'), progress('Read 12 clauses.')])).toBe('Reading clauses 13 to 24');
  });

  it('shows any other message as the API wrote it, such as re-reading skipped clauses', () => {
    const events = [progress('Found 13 clauses. Reading them now.'), progress('Read 11 clauses.'), progress('Reading 2 skipped clauses again.')];
    expect(readingProgress(events)).toBe('Reading 2 skipped clauses again.');
  });

  it('shows the last message once every clause is read', () => {
    expect(readingProgress([progress('Found 1 clause. Reading them now.'), progress('Read 1 clause.')])).toBe('Read 1 clause.');
  });
});
