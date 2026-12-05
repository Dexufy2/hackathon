import { readFileSync } from 'node:fs';
import type { Page, Request, Route } from '@playwright/test';
import {
  PolicyModelSchema, splitClauses,
  type Clause, type ClauseReading, type PolicyModel, type PolicyRule, type PolicyVersion, type Project, type Question,
} from '@civic/core';

// A fresh upload whose reading job is mocked in the browser, so no flow ever starts the real reading job or calls the
// AI. The SKAS 2026 sample text is split by core's own splitClauses into its 13 clauses on two pages, read into a
// PolicyModel that core's schema checks, with two questions: one the reader proposes an answer for, one it doesn't.
// Every call for the mocked project, and the job's event stream, is answered here; other GETs reach the real API, and
// any other write to the API is refused and recorded, so a slip can never spend AI credit.

export const FRESH_ID = 'p-e2e-fresh';
export const FRESH_JOB = 'job-e2e-reading';
const WEB_ORIGIN = 'http://localhost:5173';
const SOURCE = new URL('../apps/api/fixtures/skas-2026/policy-source.txt', import.meta.url);
/** The sample's own PDF, used as the file the officer drops. Its upload is mocked, so it is never read. */
export const SAMPLE_PDF = new URL('../apps/api/fixtures/skas-2026/policy.pdf', import.meta.url);

type Status = ClauseReading['status'];
type PlainReading = { status: Status; summary: string; quote?: string };

/** What the mocked reader understood of each clause, in clause order. */
const READINGS: Record<string, PlainReading> = {
  '1': { status: 'no_rule', summary: 'Says what the aid is for.' },
  '2': { status: 'no_rule', summary: 'Recipients are Sarawakians who live in Sarawak.' },
  '3': { status: 'rule', summary: 'Only people on the STR 2026 list are paid.' },
  '4': { status: 'rule', summary: 'Households earning RM5,000 or less a month get RM1,100.' },
  '5': { status: 'rule', summary: 'Single people aged 21 to 59 earning RM2,500 or less get RM375.' },
  '6': { status: 'unclear', summary: 'Seniors without a spouse may get RM600; who counts as one is unclear.', quote: 'without eligible children' },
  '7': { status: 'rule', summary: 'No new applications or appeals are taken.' },
  '8': { status: 'no_rule', summary: 'Payment comes in three phases.' },
  '9': { status: 'rule', summary: 'Recipients need an active S Pay Global account.' },
  '10': { status: 'rule', summary: 'Recipients acknowledge the claim once in the app before mid-December.' },
  '11': { status: 'no_rule', summary: 'There are no fees.' },
  '12': { status: 'no_rule', summary: 'Bedridden recipients go to the Welfare Department.' },
  '13': { status: 'no_rule', summary: 'Lists where to get help.' },
};

const RULES: PolicyRule[] = [
  { id: 'R3', clauseId: '3', quote: 'Recipients are determined from Sumbangan Tunai Rahmah (STR) 2026 recipient data', source: 'document', kind: 'list_required', appealAvailable: 'unknown' },
  {
    id: 'R4', clauseId: '4', quote: 'monthly gross income RM5,000 or below', source: 'document', kind: 'eligibility', category: 'Household',
    conditions: [{ field: 'householdIncome', op: '<=', value: 5000 }, { field: 'householdType', op: 'in', values: ['married', 'single_parent', 'widowed', 'divorced'] }],
  },
  {
    id: 'R5', clauseId: '5', quote: 'monthly gross income RM2,500 or below', source: 'document', kind: 'eligibility', category: 'Single',
    conditions: [{ field: 'householdIncome', op: '<=', value: 2500 }, { field: 'age', op: '>=', value: 21 }, { field: 'age', op: '<=', value: 59 }],
  },
  { id: 'R7', clauseId: '7', quote: 'new applications or appeals are not accepted', source: 'document', kind: 'list_required', appealAvailable: false },
  { id: 'R9', clauseId: '9', quote: 'must have an active S Pay Global account', source: 'document', kind: 'step', stepName: 'Activate the account', order: 1, channels: ['app'], proxyAllowed: 'unknown' },
  { id: 'R10', clauseId: '10', quote: 'acknowledge the SKAS claim request once', source: 'document', kind: 'step', stepName: 'Acknowledge the claim', order: 2, channels: ['app'], proxyAllowed: 'unknown' },
  { id: 'R10b', clauseId: '10', quote: 'must be done before mid-December 2026', source: 'document', kind: 'deadline', stepName: 'Acknowledge the claim', lateOutcome: 'excluded' },
];

export const QUESTIONS: Question[] = [
  { id: 'Q1', clauseId: '6', text: 'Does "without eligible children" mean no children under 18, or no children at all?' },
  {
    id: 'Q2', clauseId: '10', text: 'What date does "before mid-December 2026" mean?',
    proposedReading: 'The acknowledgement must be done by 15 December 2026.',
  },
];

/** Splits the sample text into its two pages, cut before clause 8, as the sample PDF prints it. */
function samplePages(): string[] {
  const text = readFileSync(SOURCE, 'utf8');
  const cut = text.indexOf('8. Payment');
  return [text.slice(0, cut), text.slice(cut)];
}

/** Builds one clause's reading from the plain table above, linking its rules and quoting the words it relied on. */
function readingOf(clause: Clause): ClauseReading {
  const plain = READINGS[clause.id] ?? { status: 'no_rule', summary: '' };
  const rules = RULES.filter((rule) => rule.clauseId === clause.id);
  const quotes = [...rules.map((rule) => rule.quote), ...(plain.quote ? [plain.quote] : [])];
  return { clauseId: clause.id, status: plain.status, plainSummary: plain.summary, quotes, ruleIds: rules.map((rule) => rule.id) };
}

/** Reads the sample into a policy model with two open questions, checked against core's schema. */
export function freshModel(): PolicyModel {
  const clauses = splitClauses(samplePages());
  return PolicyModelSchema.parse({ family: 'household_cash_aid', clauses, readings: clauses.map(readingOf), rules: RULES, questions: QUESTIONS });
}

/** A new project as POST /api/projects answers, before any PDF. */
function emptyProject(): Project {
  return {
    id: FRESH_ID, name: 'skas-2026', createdAt: '2026-12-06T08:00:00.000Z', isExample: false,
    versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [],
  };
}

/** The reading job's events as the API sends them, one `data:` line each; `retry` keeps the reconnect quick. */
function eventStream(finished: boolean): string {
  const events = [{ type: 'progress', message: 'Found 13 clauses. Reading them now.' }];
  if (finished) {
    events.push({ type: 'progress', message: 'Read 12 clauses.' }, { type: 'progress', message: 'Read 1 clause.' });
  }
  const lines = events.map((event) => `data: ${JSON.stringify(event)}\n\n`);
  const done = finished ? [`data: ${JSON.stringify({ type: 'done', data: { clauses: 13, read: 13, questions: 2 } })}\n\n`] : [];
  return ['retry: 1500\n\n', ...lines, ...done].join('');
}

const CORS = { 'access-control-allow-origin': WEB_ORIGIN, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,OPTIONS' };

/** Answers with JSON and the CORS headers the real API would send. */
function json(route: Route, body: unknown, status = 200): Promise<void> {
  return route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
}

/** The mocked server's state for one test: the project as it is now, and how the job stream has been served. */
export interface FreshReading {
  project: Project;
  /** Writes that reached no mock and were refused, as "METHOD path". */
  refused: string[];
  /** How many times the browser opened the job's event stream. */
  streamOpens: number;
  /** Set, the next policy upload is refused with this message, as the API refuses a scanned PDF. */
  refuseNextUpload?: string;
}

/** Installs the mocks for a fresh upload of the sample and returns their live state. */
export async function mockFreshReading(page: Page): Promise<FreshReading> {
  const state: FreshReading = { project: emptyProject(), refused: [], streamOpens: 0 };
  await page.route('**/api/**', (route) => answer(route, route.request(), state));
  return state;
}

/** Answers one API call: the mocked project and job, real GETs for everything else, and refuses any other write. */
async function answer(route: Route, request: Request, state: FreshReading): Promise<void> {
  const method = request.method();
  const path = new URL(request.url()).pathname;
  const base = `/api/projects/${FRESH_ID}`;
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  if (method === 'POST' && path === '/api/projects') return json(route, state.project, 201);
  if (method === 'GET' && path === base) return json(route, state.project);
  if (method === 'POST' && path === `${base}/policy`) return startReading(route, state);
  if (method === 'GET' && path === `/api/jobs/${FRESH_JOB}/events`) return serveEvents(route, state);
  if (method === 'PATCH' && path.startsWith(`${base}/questions/`)) return saveAnswer(route, request, state);
  if (method === 'POST' && path === `${base}/policy/confirm`) return confirm(route, state);
  if (method === 'GET') return route.continue();
  state.refused.push(`${method} ${path}`);
  return route.abort();
}

/** Starts the reading job, or refuses this one upload with the test's message and the API's 400 { error }. */
function startReading(route: Route, state: FreshReading): Promise<void> {
  const refusal = state.refuseNextUpload;
  if (refusal === undefined) return json(route, { jobId: FRESH_JOB });
  state.refuseNextUpload = undefined;
  return json(route, { error: refusal }, 400);
}

/** Serves the job: the first connection ends mid-reading, the reconnect replays it to the end and saves version 1. */
function serveEvents(route: Route, state: FreshReading): Promise<void> {
  state.streamOpens += 1;
  const finished = state.streamOpens > 1;
  if (finished && state.project.versions.length === 0) {
    state.project = { ...state.project, pdfName: 'skas-2026.pdf', versions: [{ number: 1, model: freshModel(), editedClauseIds: [] }] };
  }
  return route.fulfill({ status: 200, headers: { ...CORS, 'cache-control': 'no-cache' }, contentType: 'text/event-stream', body: eventStream(finished) });
}

/** Saves an answer on the mocked version 1, as PATCH /questions/:qid does, and returns the question. */
function saveAnswer(route: Route, request: Request, state: FreshReading): Promise<void> {
  const questionId = new URL(request.url()).pathname.split('/').at(-1);
  const version = state.project.versions[0];
  const question = version?.model.questions.find((q) => q.id === questionId);
  if (!version || !question) return json(route, { error: 'This question no longer exists.' }, 404);
  question.answer = request.postDataJSON() as NonNullable<Question['answer']>;
  return json(route, question);
}

/** Confirms the mocked version 1 with no AI call, as the API does when every answer is "Yes, that's right". */
function confirm(route: Route, state: FreshReading): Promise<void> {
  const version = state.project.versions[0];
  if (!version || version.model.questions.some((q) => !q.answer)) return json(route, { error: 'Answer every question first.' }, 409);
  const confirmed: PolicyVersion = { ...version, confirmedAt: '2026-12-06T08:10:00.000Z' };
  state.project = {
    ...state.project,
    versions: [confirmed],
    approvals: [{ at: confirmed.confirmedAt ?? '', what: 'Confirmed the reading of version 1' }],
  };
  return json(route, confirmed);
}
