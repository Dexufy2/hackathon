import type { Clause } from '../types/policy.js';

export interface ChunkOptions {
  softMinTokens?: number;
  targetTokens?: number;
  maxTokens?: number;
}

const DEFAULT_SOFT_MIN_TOKENS = 2500;
const DEFAULT_TARGET_TOKENS = 3000;
const DEFAULT_MAX_TOKENS = 3500;

const MAJOR_SECTION_ID = /^(?:Bahagian|Bab|Jadual|Lampiran|Part|Chapter|Schedule|Appendix)\b/i;
const TOP_LEVEL_INTEGER_ID = /^\d+$/;

/** Estimates token count deterministically at ~4 characters per token. */
export function estimateTokens(text: string): number {
  return text.length === 0 ? 0 : Math.ceil(text.length / 4);
}

/** Estimates the prompt token budget consumed by a single formatted clause. */
export function estimateClauseTokens(clause: Clause): number {
  return estimateTokens(`Clause ${clause.id} (page ${clause.page}):\n${clause.text}`) + 8;
}

/** Tells whether a clause begins a new major policy section or top-level clause. */
function isMajorSectionBoundary(clause: Clause): boolean {
  return MAJOR_SECTION_ID.test(clause.id) || TOP_LEVEL_INTEGER_ID.test(clause.id);
}

/** Groups clauses into token-budgeted chunks without ever splitting inside a clause or table. */
export function chunkClauses(clauses: Clause[], options?: ChunkOptions): Clause[][] {
  if (clauses.length === 0) return [];

  const softMinTokens = options?.softMinTokens ?? DEFAULT_SOFT_MIN_TOKENS;
  const _targetTokens = options?.targetTokens ?? DEFAULT_TARGET_TOKENS;
  void _targetTokens;
  const maxTokens = options?.maxTokens ?? DEFAULT_MAX_TOKENS;

  const tokenCounts = clauses.map(estimateClauseTokens);
  const totalTokens = tokenCounts.reduce((sum, count) => sum + count, 0);
  if (totalTokens <= maxTokens) return [clauses.slice()];

  const chunks: Clause[][] = [];
  let currentChunk: Clause[] = [];
  let currentTokens = 0;

  for (let i = 0; i < clauses.length; i += 1) {
    const next = clauses[i]!;
    const nextTokens = tokenCounts[i]!;

    const exceedsMax = currentChunk.length > 0 && currentTokens + nextTokens > maxTokens;
    const cleanSectionBreak =
      currentChunk.length > 0 && currentTokens >= softMinTokens && isMajorSectionBoundary(next);

    if (exceedsMax || cleanSectionBreak) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentTokens = 0;
    }

    currentChunk.push(next);
    currentTokens += nextTokens;
  }

  if (currentChunk.length > 0) chunks.push(currentChunk);
  return chunks;
}

/** Splits a multi-clause chunk into two token-balanced halves without splitting any clause. */
export function splitChunkInHalf(chunk: Clause[]): [Clause[], Clause[]] | null {
  if (chunk.length < 2) return null;

  const tokenCounts = chunk.map(estimateClauseTokens);
  const totalTokens = tokenCounts.reduce((sum, count) => sum + count, 0);

  let bestIndex = 1;
  let bestDiff = Infinity;
  let leftTokens = 0;

  for (let k = 1; k <= chunk.length - 1; k += 1) {
    leftTokens += tokenCounts[k - 1]!;
    const rightTokens = totalTokens - leftTokens;
    const diff = Math.abs(leftTokens - rightTokens);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIndex = k;
    }
  }

  return [chunk.slice(0, bestIndex), chunk.slice(bestIndex)];
}
