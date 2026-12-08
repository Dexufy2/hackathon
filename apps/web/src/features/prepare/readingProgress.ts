import type { StageStep } from '@components/StageLoader/StageLoader';
import { prepareWords } from '@constants/copy';
import type { JobEvent } from '@domain/jobs';

// Turns the reading job's events into the bar's one line and the StageLoader's live stage breakdown. The API says
// "Found 13 clauses. Reading them now.", then "Read 12 clauses." as each chunk finishes. Chunks are read at the same
// time and can finish in any order, so the line only counts, as in "Read 1 of 13 clauses". A second pass for skipped
// clauses ("Reading 2 skipped clauses again.") is counted on its own, so the count never runs past what was found.

const FOUND = /^Found (\d+) clauses?\b/;
const AGAIN = /^Reading (\d+) skipped clauses? again\b/;
const READ = /^Read (\d+) clauses?\b/;
const LINE_READ_OF = /^Read (\d+) of (\d+) (skipped )?clauses?/;
const LINE_READING_COUNT = /^Reading (\d+) clauses?/;

/** Live clause counts derived from the reading job's progress events. */
export interface ReadingCounts {
  total: number;
  read: number;
  again: boolean;
}

/** Props slice driving the Prepare StageLoader while a policy document is being read. */
export interface ReadingStage {
  title: string;
  badge: string;
  statusText: string;
  progressPct?: number;
  steps: StageStep[];
}

/** Walks the progress events into the active clause-reading pass and the latest message. */
function walkEvents(events: JobEvent[]): { pass?: ReadingCounts; last?: string } {
  let pass: ReadingCounts | undefined;
  let last: string | undefined;
  for (const event of events) {
    if (event.type !== 'progress') continue;
    last = event.message;
    pass = nextPass(pass, event.message);
  }
  return { pass, last };
}

/** Returns clamped clause counts from the reading job's events, or undefined before clauses are counted. */
export function readingCounts(events: JobEvent[]): ReadingCounts | undefined {
  const { pass } = walkEvents(events);
  if (!pass) return undefined;
  return { ...pass, read: Math.min(pass.read, pass.total) };
}

/** Writes the reading's progress line from its events, or undefined before the first progress event. */
export function readingProgress(events: JobEvent[]): string | undefined {
  const { pass, last } = walkEvents(events);
  if (!pass) return last;
  const read = Math.min(pass.read, pass.total);
  if (pass.again) return read === 0 ? last : prepareWords.readSkipped(read, pass.total);
  return read === 0 ? prepareWords.readingCount(pass.total) : prepareWords.readCount(read, pass.total);
}

/** Moves the count on by one message: Found or a re-read starts a pass, and each Read adds its chunk to it. */
function nextPass(pass: ReadingCounts | undefined, message: string): ReadingCounts | undefined {
  const found = FOUND.exec(message);
  if (found) return { total: Number(found[1]), read: 0, again: false };
  const again = AGAIN.exec(message);
  if (again) return { total: Number(again[1]), read: 0, again: true };
  const read = READ.exec(message);
  return read && pass ? { ...pass, read: pass.read + Number(read[1]) } : pass;
}

/** Parses clause counts from a formatted progress line when structured counts were not supplied. */
function countsFromLine(line?: string): ReadingCounts | undefined {
  if (!line) return undefined;
  const readOf = LINE_READ_OF.exec(line);
  if (readOf) return { read: Number(readOf[1]), total: Number(readOf[2]), again: Boolean(readOf[3]) };
  const reading = LINE_READING_COUNT.exec(line);
  if (reading) return { read: 0, total: Number(reading[1]), again: false };
  return undefined;
}

/** Computes a truthful completion percentage for the reading stage, or undefined before clauses are counted. */
function readingPercent(counts?: ReadingCounts): number | undefined {
  if (!counts || counts.total <= 0) return undefined;
  if (counts.again) return Math.min(96, Math.round(70 + (counts.read / counts.total) * 26));
  if (counts.read >= counts.total) return 96;
  if (counts.read === 0) return 6;
  return Math.max(8, Math.round((counts.read / counts.total) * 100));
}

/** Picks the live status sentence for StageLoader without duplicating the check bar's exact clause-count line. */
function readingStatusText(line: string | undefined, counts: ReadingCounts | undefined): string {
  if (!counts || counts.total <= 0) {
    return line?.startsWith('Uploading ')
      ? 'Uploading policy document and checking selectable text…'
      : 'Extracting text and identifying policy clauses…';
  }
  const noun = counts.total === 1 ? 'clause' : 'clauses';
  if (counts.again) return `Re-checking ${counts.read} / ${counts.total} skipped ${noun} with AI…`;
  if (counts.read >= counts.total) return 'Identifying unclear wording and preparing clarifying questions…';
  if (counts.read > 0) return `Analysing policy clauses with AI (${counts.read} / ${counts.total} complete)…`;
  return `Found ${counts.total} ${noun} — starting AI clause reading…`;
}

/** Builds the live StageLoader view model for an active policy reading job. */
export function buildReadingStage(
  job: { line?: string; counts?: ReadingCounts },
  options: { pdfName?: string; replacing?: boolean } = {},
): ReadingStage {
  const counts = job.counts ?? countsFromLine(job.line);
  const total = counts?.total ?? 0;
  const read = counts?.read ?? 0;
  const again = counts?.again ?? false;
  const finishedReading = total > 0 && !again && read >= total;
  const clauseWord = total === 1 ? 'clause' : 'clauses';
  const steps: StageStep[] = [
    {
      id: 'extract',
      label: 'Extracting policy text & structure',
      detail: total > 0 ? `${total} ${clauseWord} found` : 'Checking selectable text and section boundaries',
      state: total > 0 ? 'done' : 'active',
    },
    {
      id: 'read',
      label: 'Reading policy clauses with AI',
      detail: total > 0
        ? (again ? `Re-checking ${read} / ${total} skipped ${clauseWord}` : `${read} / ${total} ${clauseWord} analysed`)
        : undefined,
      state: total === 0 ? 'pending' : finishedReading ? 'done' : 'active',
    },
    {
      id: 'questions',
      label: 'Identifying ambiguities & questions',
      detail: finishedReading ? 'Preparing plain-English summaries and clarifying questions' : undefined,
      state: finishedReading ? 'active' : 'pending',
    },
  ];
  return {
    title: options.replacing ? 'Reading replacement policy' : 'Reading your policy document',
    badge: options.pdfName ?? 'Policy reader',
    statusText: readingStatusText(job.line, counts),
    progressPct: readingPercent(counts),
    steps,
  };
}
