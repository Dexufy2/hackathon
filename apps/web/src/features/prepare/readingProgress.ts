import { prepareWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';

// Turns the reading job's events into the bar's one line. The API reports "Found 13 clauses. Reading them now.", then
// "Read 12 clauses." per chunk of at most 12, so the line can say which clauses are being read now, as in
// "Reading clauses 1 to 12". Any other message (such as re-reading skipped clauses) is shown as the API wrote it.

const CHUNK_SIZE = 12;
const FOUND = /^Found (\d+) clauses?\b/;
const READ = /^Read (\d+) clauses?\b/;

/** Writes the reading's progress line from its events, or undefined before the first progress event. */
export function readingProgress(events: JobEvent[]): string | undefined {
  let found: number | undefined;
  let read = 0;
  let last: string | undefined;
  for (const event of events) {
    if (event.type !== 'progress') continue;
    last = event.message;
    const foundMatch = FOUND.exec(event.message);
    const readMatch = READ.exec(event.message);
    if (foundMatch) found = Number(foundMatch[1]);
    if (readMatch) read += Number(readMatch[1]);
  }
  const expected = last !== undefined && (FOUND.test(last) || READ.test(last));
  if (found === undefined || !expected || read >= found) return last;
  return prepareWords.readingRange(read + 1, Math.min(read + CHUNK_SIZE, found));
}
