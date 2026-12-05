import { prepareWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';

// Turns the reading job's events into the bar's one line. The API says "Found 13 clauses. Reading them now.", then
// "Read 12 clauses." as each chunk finishes. Chunks are read at the same time and can finish in any order, so the
// line only counts, as in "Read 1 of 13 clauses". A second pass for skipped clauses ("Reading 2 skipped clauses
// again.") is counted on its own, so the count never runs past what was found. Any other message shows as written.

const FOUND = /^Found (\d+) clauses?\b/;
const AGAIN = /^Reading (\d+) skipped clauses? again\b/;
const READ = /^Read (\d+) clauses?\b/;

/** One pass of the reading: how many clauses it reads, how many are read, and whether it re-reads skipped ones. */
interface Pass {
  total: number;
  read: number;
  again: boolean;
}

/** Writes the reading's progress line from its events, or undefined before the first progress event. */
export function readingProgress(events: JobEvent[]): string | undefined {
  let pass: Pass | undefined;
  let last: string | undefined;
  for (const event of events) {
    if (event.type !== 'progress') continue;
    last = event.message;
    pass = nextPass(pass, event.message);
  }
  if (!pass) return last;
  const read = Math.min(pass.read, pass.total);
  if (pass.again) return read === 0 ? last : prepareWords.readSkipped(read, pass.total);
  return read === 0 ? prepareWords.readingCount(pass.total) : prepareWords.readCount(read, pass.total);
}

/** Moves the count on by one message: Found or a re-read starts a pass, and each Read adds its chunk to it. */
function nextPass(pass: Pass | undefined, message: string): Pass | undefined {
  const found = FOUND.exec(message);
  if (found) return { total: Number(found[1]), read: 0, again: false };
  const again = AGAIN.exec(message);
  if (again) return { total: Number(again[1]), read: 0, again: true };
  const read = READ.exec(message);
  return read && pass ? { ...pass, read: pass.read + Number(read[1]) } : pass;
}
