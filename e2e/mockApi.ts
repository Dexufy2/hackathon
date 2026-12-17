import { readFileSync } from 'node:fs';
import type { Page, Request, Route } from '@playwright/test';
import type { PolicyVersion, Project, Question } from '@civic/core';
import { buildExampleIssueDetail, buildExampleReport, sortExampleIssues, trimExample } from './exampleApi.js';
import { FRESH_ID, freshModel, freshProject } from './freshReading.js';
import { AMEND_JOB, APPROVE_JOB, approvalEvents, approveDraft, buildDraft } from './remediationApi.js';

// The API as the e2e flows see it, mocked in the browser so no flow writes to the real server or calls the AI. It
// holds its own projects: the list Home shows, the SKAS 2026 example (made from the committed fixture, as the API's
// exampleSeed.ts copies it) and a fresh project whose reading job is mocked. Unmocked GETs reach the
// real API; any other write is refused and recorded, so a slip can never spend AI credit or leave a project behind.

export const EXAMPLE_ID = 'p-e2e-example';
const FRESH_JOB = 'job-e2e-reading';
const WEB_ORIGIN = 'http://localhost:5173';
const EXAMPLE_FIXTURE = new URL('../apps/api/fixtures/skas-2026/project.json', import.meta.url);
const CORS = { 'access-control-allow-origin': WEB_ORIGIN, 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,OPTIONS' };

/** The mocked server's state for one test. */
export interface MockApi {
  /** The fresh project as it is now; listed once Home has created it. */
  project: Project;
  created: boolean;
  /** Extra past tests already on the server, for checking a long scrolling list on Home. */
  pastTests: Project[];
  /** The example, once it has been made. */
  example?: Project;
  /** Set, serves the example trimmed to how it stood once this version was retested. */
  exampleUpTo?: number;
  /** How many times POST /api/projects/example ran. */
  examplesMade: number;
  /** Writes that reached no mock and were refused, as "METHOD path". */
  refused: string[];
  /** How many times the browser opened the reading job's event stream. */
  streamOpens: number;
  /** Set, the reading job never finishes, so a flow can look at the reading loader for as long as it needs. */
  holdReading?: boolean;
  /** Set, the next policy upload is refused with this message, as the API refuses a scanned PDF. */
  refuseNextUpload?: string;
  /** The issues the last amendment request asked to fix, until its job's stream saves the draft. */
  amendAsked?: string[];
  /** The edits the last approval sent, until its job's stream saves and retests the version. */
  approveAsked?: { clauseId: string; newText: string }[];
  /** How many amendment drafts (AI calls on the real API) the flows asked for. */
  amendRequests: number;
  /** How long the approval stream waits before it answers, so a flow can see the verification screen. */
  approveDelayMs: number;
}

/** Builds non-example past projects with confirmed version 1, so Home loads "Current step: Population" on every row. */
export function seedPastTests(count = 20): Project[] {
  const model = freshModel();
  return Array.from({ length: count }, (_, index) => {
    const number = index + 1;
    const minute = String(index % 60).padStart(2, '0');
    const createdAt = `2026-12-05T08:${minute}:00.000Z`;
    return {
      id: `p-e2e-past-${number}`,
      name: `Past welfare policy ${number}`,
      createdAt,
      isExample: false,
      pdfName: `policy-${number}.pdf`,
      versions: [{ number: 1, model, editedClauseIds: [], confirmedAt: '2026-12-05T09:00:00.000Z' }],
      suite: [],
      runs: [],
      issues: [],
      retests: [],
      aiLog: [],
      approvals: [],
    };
  });
}

/** Installs the mocked API on a page and returns its live state. */
export async function mockApi(page: Page): Promise<MockApi> {
  const state: MockApi = {
    project: freshProject(), created: false, pastTests: [], examplesMade: 0, refused: [], streamOpens: 0, amendRequests: 0, approveDelayMs: 1500,
  };
  await page.route('**/api/**', (route) => answer(route, route.request(), state));
  return state;
}

/** Answers with JSON and the CORS headers the real API would send. */
function json(route: Route, body: unknown, status = 200): Promise<void> {
  return route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
}

/** Answers one API call: the mocked projects and job, real GETs for anything else, and refuses any other write. */
async function answer(route: Route, request: Request, state: MockApi): Promise<void> {
  const method = request.method();
  const path = new URL(request.url()).pathname;
  if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  if (path === '/api/projects' || path.startsWith('/api/projects/')) return answerProjects(route, request, state);
  if (method === 'GET' && path === `/api/jobs/${FRESH_JOB}/events`) return serveEvents(route, state);
  if (method === 'GET' && path === `/api/jobs/${AMEND_JOB}/events`) return serveAmendment(route, state);
  if (method === 'GET' && path === `/api/jobs/${APPROVE_JOB}/events`) return serveApproval(route, state);
  if (method === 'GET') return route.continue();
  return refuse(route, state);
}

/** Answers the project routes from the mock's own projects; a project it doesn't hold is not found. */
function answerProjects(route: Route, request: Request, state: MockApi): Promise<void> {
  const method = request.method();
  const path = new URL(request.url()).pathname;
  const fresh = `/api/projects/${FRESH_ID}`;
  if (method === 'GET' && path === '/api/projects') return json(route, listed(state));
  if (method === 'POST' && path === '/api/projects') return createFresh(route, state);
  if (method === 'POST' && path === '/api/projects/example') return makeExample(route, state);
  if (method === 'POST' && state.example && path === `/api/projects/${EXAMPLE_ID}/amendments`) return askAmendments(route, request, state);
  if (method === 'POST' && state.example && path === `/api/projects/${EXAMPLE_ID}/amendments/approve`) return askApproval(route, request, state);
  const example = servedExample(state);
  if (method === 'GET' && example && (path === `/api/projects/${EXAMPLE_ID}` || path.startsWith(`/api/projects/${EXAMPLE_ID}/`))) {
    return answerExample(route, path, example, new URL(request.url()).searchParams.get('language'));
  }
  if (method === 'POST' && path.endsWith('/delete')) {
    state.pastTests = state.pastTests.filter((project) => path !== `/api/projects/${project.id}/delete`);
    return json(route, true);
  }
  const past = method === 'GET' ? state.pastTests.find((project) => path === `/api/projects/${project.id}`) : undefined;
  if (past) return json(route, past);
  if (method === 'GET' && path === fresh) return json(route, state.project);
  if (method === 'POST' && path === `${fresh}/policy`) return startReading(route, state);
  if (method === 'PATCH' && path.startsWith(`${fresh}/questions/`)) return saveAnswer(route, request, state);
  if (method === 'POST' && path === `${fresh}/policy/confirm`) return confirm(route, state);
  if (method === 'GET') return json(route, { error: "This project doesn't exist." }, 404);
  return refuse(route, state);
}

/** Refuses a write no mock answers, and records it so the test can fail on it. */
function refuse(route: Route, state: MockApi): Promise<void> {
  const request = route.request();
  state.refused.push(`${request.method()} ${new URL(request.url()).pathname}`);
  return route.abort();
}

/** Lists the mock's projects as GET /api/projects does: newest first, summary fields only. */
function listed(state: MockApi): Pick<Project, 'id' | 'name' | 'createdAt' | 'isExample'>[] {
  const projects = [...(state.created ? [state.project] : []), ...(state.example ? [state.example] : []), ...state.pastTests];
  return projects
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ id, name, createdAt, isExample }) => ({ id, name, createdAt, isExample }));
}

/** Creates the fresh project, as POST /api/projects does. */
function createFresh(route: Route, state: MockApi): Promise<void> {
  state.created = true;
  return json(route, state.project, 201);
}

/** Gives the example as the browser should see it now, trimmed when exampleUpTo is set. */
function servedExample(state: MockApi): Project | undefined {
  return state.example ? trimExample(state.example, state.exampleUpTo) : undefined;
}

/** Answers GET routes on the example project: project JSON, running test check, issues, issue detail and report. */
function answerExample(route: Route, path: string, example: Project, language: string | null): Promise<void> {
  const base = `/api/projects/${EXAMPLE_ID}`;
  if (path === base) return json(route, example);
  if (path === `${base}/runs/current`) return json(route, { error: 'No test is running for this project.' }, 404);
  if (path === `${base}/issues`) return json(route, { issues: sortExampleIssues(example.issues) });
  if (path.startsWith(`${base}/issues/`)) {
    const issueId = decodeURIComponent(path.slice(`${base}/issues/`.length));
    const detail = buildExampleIssueDetail(example, issueId);
    return json(route, detail.body, detail.status);
  }
  if (path === `${base}/report`) return json(route, buildExampleReport(example, language === 'ms' ? 'ms' : 'en'));
  return json(route, { error: "This project doesn't exist." }, 404);
}

/** Makes the example from the committed fixture under the mock's id, as the API's exampleSeed.ts copies it. */
function makeExample(route: Route, state: MockApi): Promise<void> {
  const template = JSON.parse(readFileSync(EXAMPLE_FIXTURE, 'utf8')) as Project;
  state.example = { ...template, id: EXAMPLE_ID, name: 'SKAS 2026 example', createdAt: '2026-12-06T07:00:00.000Z', isExample: true };
  state.examplesMade += 1;
  return json(route, servedExample(state), 201);
}

/** Starts the reading job, or refuses this one upload with the test's message and the API's 400 { error }. */
function startReading(route: Route, state: MockApi): Promise<void> {
  const refusal = state.refuseNextUpload;
  if (refusal === undefined) return json(route, { jobId: FRESH_JOB });
  state.refuseNextUpload = undefined;
  return json(route, { error: refusal }, 400);
}

/**
 * The reading job's events as the API sends them, one `data:` line each; `retry` keeps the reconnect quick. The API
 * reads its two chunks (12 clauses and 1) at the same time, so the one-clause chunk can finish first, as it does here.
 */
function eventStream(finished: boolean): string {
  const events = [{ type: 'progress', message: 'Found 13 clauses. Reading them now.' }, { type: 'progress', message: 'Read 1 clause.' }];
  if (finished) events.push({ type: 'progress', message: 'Read 12 clauses.' });
  const lines = events.map((event) => `data: ${JSON.stringify(event)}\n\n`);
  const done = finished ? [`data: ${JSON.stringify({ type: 'done', data: { clauses: 13, read: 13, questions: 2 } })}\n\n`] : [];
  return ['retry: 1500\n\n', ...lines, ...done].join('');
}

/** Serves the job: the first connection ends mid-reading, the reconnect replays it to the end and saves version 1;
 * with holdReading set, every connection ends mid-reading. */
function serveEvents(route: Route, state: MockApi): Promise<void> {
  state.streamOpens += 1;
  const finished = !state.holdReading && state.streamOpens > 1;
  if (finished && state.project.versions.length === 0) {
    state.project = { ...state.project, pdfName: 'skas-2026.pdf', versions: [{ number: 1, model: freshModel(), editedClauseIds: [] }] };
  }
  return route.fulfill({ status: 200, headers: { ...CORS, 'cache-control': 'no-cache' }, contentType: 'text/event-stream', body: eventStream(finished) });
}

/** Saves an answer on the mocked version 1, as PATCH /questions/:qid does, and returns the question. */
function saveAnswer(route: Route, request: Request, state: MockApi): Promise<void> {
  const questionId = new URL(request.url()).pathname.split('/').at(-1);
  const version = state.project.versions[0];
  const question = version?.model.questions.find((q) => q.id === questionId);
  if (!version || !question) return json(route, { error: 'This question no longer exists.' }, 404);
  question.answer = request.postDataJSON() as NonNullable<Question['answer']>;
  return json(route, question);
}

/**
 * Confirms the mocked version 1 in place of the API. The flows answer one question with Clarify, so the real API would
 * first rewrite that clause with the AI; the mock makes no AI call and confirms the reading as it stands.
 */
function confirm(route: Route, state: MockApi): Promise<void> {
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

/** Writes job events as the API streams them, one `data:` line each, ending the stream. */
function streamBody(events: unknown[]): string {
  return ['retry: 1500\n\n', ...events.map((event) => `data: ${JSON.stringify(event)}\n\n`)].join('');
}

/** Starts the mocked amendment job, as POST /amendments does. */
function askAmendments(route: Route, request: Request, state: MockApi): Promise<void> {
  state.amendAsked = (request.postDataJSON() as { issueIds: string[] }).issueIds;
  state.amendRequests += 1;
  return json(route, { jobId: AMEND_JOB });
}

/** Starts the mocked approval job, as POST /amendments/approve does. */
function askApproval(route: Route, request: Request, state: MockApi): Promise<void> {
  state.approveAsked = (request.postDataJSON() as { edits: { clauseId: string; newText: string }[] }).edits;
  return json(route, { jobId: APPROVE_JOB });
}

/** Serves the amendment job: saves the coordinated draft on the example, then ends with it. */
function serveAmendment(route: Route, state: MockApi): Promise<void> {
  if (state.example && state.amendAsked) {
    state.example = { ...state.example, amendmentDraft: buildDraft(state.example, state.amendAsked) };
    state.amendAsked = undefined;
  }
  const events = [{ type: 'progress', message: 'Drafting amendments.' }, { type: 'done', data: state.example?.amendmentDraft }];
  return route.fulfill({ status: 200, headers: { ...CORS, 'cache-control': 'no-cache' }, contentType: 'text/event-stream', body: streamBody(events) });
}

/** Serves the approval job after a short wait: saves and retests the next version, then ends with its stages. */
async function serveApproval(route: Route, state: MockApi): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, state.approveDelayMs));
  if (state.example && state.approveAsked) {
    state.example = approveDraft(state.example, state.approveAsked);
    state.approveAsked = undefined;
  }
  const version = state.example?.versions.at(-1)?.number ?? 0;
  return route.fulfill({ status: 200, headers: { ...CORS, 'cache-control': 'no-cache' }, contentType: 'text/event-stream', body: streamBody(approvalEvents(version)) });
}
