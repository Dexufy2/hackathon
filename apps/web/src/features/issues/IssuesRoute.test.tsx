import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok, type Citizen, type Journey, type PolicyVersion, type ProjectResponse as Project, type Result } from '@civic/core';
import { issuesWords } from '@constants/copy';
import type { IssueAnswer, IssueDetail, ListedIssue } from '@domain/issues';
import type { ProjectOutletContext } from '@domain/projects';
import { askAboutIssue, getIssue, listIssues } from '@services/issueApi';
import { IssueDetailRoute, IssuesRoute } from './index';

vi.mock('@services/issueApi', () => ({ listIssues: vi.fn(), getIssue: vi.fn(), askAboutIssue: vi.fn() }));

const AT = '2026-12-06T09:00:00.000Z';
const CLAUSE_10 = { id: '10', text: 'Recipients must acknowledge receipt through the S Pay Global app.', page: 1 };
const CLAUSE_12 = { id: '12', text: 'Recipients who cannot travel may be visited at home.', page: 2 };
const IMPACT = 'About 40% of Sarawak households qualify on income. This issue blocks those who also can\'t use the app. How many that is hasn\'t been measured.';
const BUDGET = "You've reached the AI spending limit for Civic Zero. The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue.";

/** A test citizen in Sarawak who can't use the app. */
function citizen(id: string, name: string): Citizen {
  return {
    id, name, story: '', origin: 'pairwise', round: 1, createdInVersion: 1,
    facts: [
      { key: 'age', value: 67, source: 'assumed' },
      { key: 'state', value: 'SWK', source: 'data' },
      { key: 'appAccess', value: 'not_usable', source: 'assumed' },
    ],
  };
}

/** A journey that passes the income check and is blocked at clause 10, or left unknown at clause 12. */
function journey(citizenId: string, outcome: 'blocked' | 'unknown'): Journey {
  const ending = outcome === 'blocked'
    ? { label: 'Acknowledge in the app', clauseId: '10', ruleId: 'r10', result: 'fail' as const, detail: "Can't use the app" }
    : { label: 'Home visit', clauseId: '12', ruleId: 'r12', result: 'unknown' as const, detail: 'The clause does not say' };
  return {
    citizenId, version: 1, outcome,
    steps: [{ label: 'Income within the limit', clauseId: '4', ruleId: 'r4', result: 'pass', detail: 'Under the limit' }, ending],
    ...(outcome === 'blocked' ? { blockedBy: { ruleId: 'r10', clauseId: '10', requirement: 'step:ack:channel' } } : {}),
  };
}

const CRITICAL: ListedIssue = {
  id: 'CZ-001', key: '10:step:ack:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
  title: 'No way to acknowledge the claim without the app', clauseId: '10', witnessIds: ['H2', 'H3'],
  firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }], impact: IMPACT,
};
const JUDGEMENT: ListedIssue = {
  id: 'CZ-002', key: '12:unclear', kind: 'unclear_rule', severity: 'medium', type: 'judgement',
  title: "Bedridden recipients aren't told how to acknowledge", clauseId: '12', witnessIds: ['H4'],
  firstSeenVersion: 1, status: 'new', history: [{ version: 1, status: 'new' }],
  aiNote: 'Clause 12 allows home visits but never says who asks for one.',
};

const DETAILS: Record<string, IssueDetail> = {
  'CZ-001': {
    issue: CRITICAL, clause: CLAUSE_10,
    witnesses: [
      { citizen: citizen('H2', 'Bob'), journey: journey('H2', 'blocked') },
      { citizen: citizen('H3', 'Kong Ah Seng'), journey: journey('H3', 'blocked') },
    ],
  },
  'CZ-002': { issue: JUDGEMENT, clause: CLAUSE_12, witnesses: [{ citizen: citizen('H4', 'Aminah'), journey: journey('H4', 'unknown') }] },
};

/** A project tested once in Sarawak, on a confirmed version 1 holding clauses 10 and 12. */
function testedProject(): Project {
  const model = { clauses: [CLAUSE_10, CLAUSE_12] } as unknown as PolicyVersion['model'];
  return {
    id: 'p1', name: 'SKAS 2026', createdAt: AT, isExample: false, issues: [CRITICAL, JUDGEMENT], retests: [],
    suite: [citizen('H2', 'Bob'), citizen('H3', 'Kong Ah Seng'), citizen('H4', 'Aminah')],
    aiLog: [], approvals: [], runs: [], versions: [{ number: 1, model, editedClauseIds: [], confirmedAt: AT }],
    population: { mode: 'public', states: ['SWK'] },
  };
}

let context: ProjectOutletContext;

/** Opens the Issues step at one address, under a stand-in for the project shell that hands down `context`. */
function openAt(url: string) {
  const router = createMemoryRouter(
    [{
      path: '/projects/:id',
      element: <Outlet context={context} />,
      children: [
        { path: 'issues', element: <IssuesRoute />, children: [{ path: ':issueId', element: <IssueDetailRoute /> }] },
        { path: 'report', element: <p>Report page</p> },
        { path: 'refine', element: <p>Refine page</p> },
      ],
    }],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

/** A promise the test settles by hand, for a question still with the AI. */
function deferred<T>() {
  let settle: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => { settle = resolve; });
  return { promise, settle };
}

beforeEach(() => {
  const project = testedProject();
  context = {
    project,
    reload: vi.fn(async () => ok(project)),
    steps: { prepare: 'done', population: 'done', test: 'done', issues: 'current', refine: 'ready', retest: 'locked', report: 'ready' },
    setStatusLine: vi.fn(),
  };
  vi.mocked(listIssues).mockResolvedValue(ok({ issues: [CRITICAL, JUDGEMENT] }));
  vi.mocked(getIssue).mockImplementation(async (_projectId, issueId) => {
    const detail = DETAILS[issueId];
    return detail ? ok(detail) : fail('This issue no longer exists.');
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('IssuesRoute and IssueDetailRoute', () => {
  it('opens the most severe issue when none is in the address, marks it in the list and fills the status line', async () => {
    const router = openAt('/projects/p1/issues');
    expect(await screen.findByRole('heading', { level: 2, name: CRITICAL.title })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/p1/issues/CZ-001');
    expect(screen.getByRole('link', { current: 'page' })).toHaveAttribute('href', '/projects/p1/issues/CZ-001');
    expect(context.setStatusLine).toHaveBeenCalledWith('2 open issues in version 1');
  });

  it('opens the first issue the list shows, never a fixed one the list hides', async () => {
    vi.mocked(listIssues).mockResolvedValue(ok({ issues: [{ ...CRITICAL, status: 'fixed' }, JUDGEMENT] }));
    const router = openAt('/projects/p1/issues');
    await waitFor(() => expect(router.state.location.pathname).toBe('/projects/p1/issues/CZ-002'));
  });

  it('opens no issue when every issue is fixed, leaving the list empty on its own', async () => {
    vi.mocked(listIssues).mockResolvedValue(ok({ issues: [{ ...CRITICAL, status: 'fixed' }, { ...JUDGEMENT, status: 'fixed' }] }));
    const router = openAt('/projects/p1/issues');
    expect(await screen.findByRole('heading', { level: 2, name: /0 of 0|issues/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/p1/issues');
    expect(getIssue).not.toHaveBeenCalled();
  });

  it('loads the list once, and opens the issue with its impact line already in place', async () => {
    const user = userEvent.setup();
    const list = deferred<Result<{ issues: ListedIssue[] }>>();
    vi.mocked(listIssues).mockReturnValueOnce(list.promise);
    openAt('/projects/p1/issues/CZ-001');
    await waitFor(() => expect(getIssue).toHaveBeenCalledWith('p1', 'CZ-001'));
    await act(async () => {});
    expect(screen.queryByRole('heading', { level: 2, name: CRITICAL.title })).not.toBeInTheDocument();
    list.settle(ok({ issues: [CRITICAL, JUDGEMENT] }));
    await screen.findByRole('heading', { level: 2, name: CRITICAL.title });
    expect(screen.getByText(/About 40% of Sarawak households/)).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /CZ-002/ }));
    await screen.findByRole('heading', { level: 2, name: JUDGEMENT.title });
    expect(listIssues).toHaveBeenCalledOnce();
  });

  it('keeps the open issue on screen, marked busy, until the next one arrives', async () => {
    const user = userEvent.setup();
    openAt('/projects/p1/issues/CZ-001');
    await screen.findByRole('heading', { level: 2, name: CRITICAL.title });
    const next = deferred<Result<IssueDetail>>();
    vi.mocked(getIssue).mockReturnValueOnce(next.promise);
    await user.click(screen.getByRole('link', { name: /CZ-002/ }));
    const shown = screen.getByRole('heading', { level: 2, name: CRITICAL.title });
    expect(shown.closest('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryAllByRole('status').filter((line) => line.textContent?.includes('Loading'))).toHaveLength(0);
    next.settle(ok(DETAILS['CZ-002']!));
    expect(await screen.findByRole('heading', { level: 2, name: JUDGEMENT.title })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: CRITICAL.title })).not.toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('counts only the test citizens still in the test, in the list and in the issue alike', async () => {
    const reached = { ...CRITICAL, witnessIds: ['H2', 'H3', 'H9'] };
    vi.mocked(listIssues).mockResolvedValue(ok({ issues: [reached, JUDGEMENT] }));
    vi.mocked(getIssue).mockResolvedValue(ok({ ...DETAILS['CZ-001']!, issue: reached }));
    openAt('/projects/p1/issues/CZ-001');
    expect(await screen.findByText('2 test citizens, both blocked at clause 10')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /CZ-001/ })).getByText('Affects 2 test citizens')).toBeInTheDocument();
    expect(screen.getAllByText('Affects 2 test citizens')).toHaveLength(2);
    expect(screen.queryByText('Affects 3 test citizens')).not.toBeInTheDocument();
  });

  it('reads the issue in the layout order: impact, then the clause, with no extra explanation lines', async () => {
    openAt('/projects/p1/issues/CZ-001');
    const impact = await screen.findByText(/About 40% of Sarawak households/);
    expect(impact).toHaveTextContent('From data');
    expect(screen.queryByText(/This shows the problem can happen/)).not.toBeInTheDocument();
    const tab = screen.getAllByText('Clause 10 · page 1 · version 1')[0]!;
    expect(impact.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByText('Affects 2 test citizens').length).toBeGreaterThan(0);
    expect(screen.queryByText(issuesWords.judgementNote)).not.toBeInTheDocument();
  });

  it('puts Ask AI in the hero header, with no Suggest a fix, and opens the Ask box in place under the title', async () => {
    const user = userEvent.setup();
    openAt('/projects/p1/issues/CZ-001');
    const askAi = await screen.findByRole('button', { name: 'Ask AI' });
    expect(screen.queryByRole('link', { name: 'Suggest a fix' })).not.toBeInTheDocument();
    expect(askAi).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Ask about this issue' })).not.toBeInTheDocument();

    await user.click(askAi);
    expect(askAi).toHaveAttribute('aria-expanded', 'true');
    const box = screen.getByRole('region', { name: 'Ask about this issue' });
    expect(document.getElementById(askAi.getAttribute('aria-controls')!)).toContainElement(box);
    expect(within(box).getByRole('textbox', { name: 'Your question' })).toHaveFocus();
    // In place: right under the title, ahead of the impact, the clause and Who this affects.
    const impact = screen.getByText(/About 40% of Sarawak households/);
    const clauseTab = screen.getAllByText('Clause 10 · page 1 · version 1')[0]!;
    const whoHeading = screen.getByRole('heading', { level: 2, name: 'Who this affects' });
    expect(askAi.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const later of [impact, clauseTab, whoHeading]) {
      expect(box.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.queryByText(/Each question uses AI|Uses AI/)).not.toBeInTheDocument();

    await user.click(askAi);
    expect(askAi).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Ask about this issue' })).not.toBeInTheDocument();
  });

  it('folds a long clause to a short quote, with a button that shows the whole clause', async () => {
    const user = userEvent.setup();
    const long = `${'Recipients must acknowledge receipt through the S Pay Global app within fourteen days. '.repeat(5)}The end.`;
    vi.mocked(getIssue).mockResolvedValue(ok({ ...DETAILS['CZ-001']!, clause: { ...CLAUSE_10, text: long } }));
    openAt('/projects/p1/issues/CZ-001');
    const toggle = await screen.findByRole('button', { name: 'Show the whole clause' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/The end\./)).not.toBeInTheDocument();
    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByText(/The end\./).length).toBeGreaterThan(0);
  });

  it('says why an issue with no test citizen left is still listed', async () => {
    const gone = { ...CRITICAL, witnessIds: ['H9'] };
    vi.mocked(listIssues).mockResolvedValue(ok({ issues: [gone, JUDGEMENT] }));
    vi.mocked(getIssue).mockResolvedValue(ok({ ...DETAILS['CZ-001']!, issue: gone, witnesses: [] }));
    openAt('/projects/p1/issues/CZ-001');
    expect(await screen.findByText(/no longer in the current test, so none are shown below/)).toBeInTheDocument();
    expect(screen.getAllByText('No test citizen in this test').length).toBeGreaterThan(0);
    expect(screen.queryByText(/Affects 0 test citizens|0 test citizens/)).not.toBeInTheDocument();
  });

  it('shows what the fix round did, in place of the batch fix, once the fix has been retested', async () => {
    const user = userEvent.setup();
    const project = testedProject();
    const model = project.versions[0]!.model;
    context = {
      ...context,
      project: {
        ...project,
        versions: [...project.versions, { number: 2, model, editedClauseIds: ['10'], confirmedAt: AT }],
        retests: [{ toVersion: 2 }] as unknown as Project['retests'],
      },
    };
    vi.mocked(listIssues).mockResolvedValue(ok({ issues: [{ ...CRITICAL, status: 'fixed' }, JUDGEMENT] }));
    const router = openAt('/projects/p1/issues');
    const round = await screen.findByRole('region', { name: 'Fix round done. Version 2 has been retested.' });
    expect(within(round).getByText(/^Issues fixed: 1\. Issues still open: 1\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Fix all open issues/ })).not.toBeInTheDocument();
    await user.click(within(round).getByRole('button', { name: 'Go to Report' }));
    expect(router.state.location.pathname).toBe('/projects/p1/report');
  });

  it('keeps the batch fix in the pinned bar before any fix round, and opens Refine with the open issues', async () => {
    const user = userEvent.setup();
    const router = openAt('/projects/p1/issues/CZ-001');
    const bar = await screen.findByRole('region', { name: 'Decide what to fix' });
    expect(screen.queryByText(/AI will propose/)).not.toBeInTheDocument();
    await user.click(within(bar).getByRole('button', { name: 'Fix all open issues (2)' }));
    expect(router.state.location.pathname).toBe('/projects/p1/refine');
    expect(router.state.location.state).toEqual({ amend: ['CZ-001', 'CZ-002'] });
  });

  it('opens the first issue of the new view when a filter hides the open one', async () => {
    const user = userEvent.setup();
    const router = openAt('/projects/p1/issues/CZ-001');
    await screen.findByRole('heading', { level: 2, name: CRITICAL.title });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by type' }), 'Needs your judgement');
    await waitFor(() => expect(router.state.location.pathname).toBe('/projects/p1/issues/CZ-002'));
    expect(await screen.findByRole('heading', { level: 2, name: JUDGEMENT.title })).toBeInTheDocument();
  });

  it('lists who the issue affects and shows the chosen citizen’s card', async () => {
    const user = userEvent.setup();
    openAt('/projects/p1/issues/CZ-001');
    expect(await screen.findByText('2 test citizens, both blocked at clause 10')).toBeInTheDocument();
    const witnesses = screen.getByRole('list', { name: 'Who this affects' });
    expect(within(witnesses).getAllByRole('button')).toHaveLength(2);
    expect(screen.getByRole('region', { name: "Bob's citizen card" })).toBeInTheDocument();
    await user.click(within(witnesses).getByRole('button', { name: /Kong Ah Seng/ }));
    const card = screen.getByRole('region', { name: "Kong Ah Seng's citizen card" });
    expect(within(card).getByRole('heading', { name: /Kong Ah Seng/ })).toBeInTheDocument();
    expect(within(witnesses).getByRole('button', { name: /Kong Ah Seng/ })).toHaveAttribute('aria-current', 'true');
  });

  it('keeps the list mounted, with its filters, when another issue opens, and keeps the detail mounted too', async () => {
    const user = userEvent.setup();
    const router = openAt('/projects/p1/issues/CZ-001');
    await screen.findByRole('heading', { level: 2, name: CRITICAL.title });
    const list = screen.getByRole('list', { name: '2 open issues' });
    const typeFilter = screen.getByRole('combobox', { name: 'Filter by type' });
    await user.selectOptions(typeFilter, 'Needs your judgement');
    await user.click(screen.getByRole('link', { name: /CZ-002/ }));
    expect(await screen.findByRole('heading', { level: 2, name: JUDGEMENT.title })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/p1/issues/CZ-002');
    expect(screen.getByRole('combobox', { name: 'Filter by type' })).toBe(typeFilter);
    expect(typeFilter).toHaveValue('judgement');
    expect(screen.getByRole('list', { name: '1 of 2 open issues' })).toBe(list);
    expect(screen.getByRole('link', { name: /CZ-002/ })).toHaveAttribute('aria-current', 'page');
  });

  it("shows a judgement issue's AI note inside Suggested by AI, with the judgement line", async () => {
    openAt('/projects/p1/issues/CZ-002');
    const note = await screen.findByText(JUDGEMENT.aiNote!);
    const frame = note.closest('[role="group"]');
    expect(frame).toHaveAccessibleName('Suggested by AI');
    const judgementNote = within(frame as HTMLElement).getByText(issuesWords.judgementNote);
    expect(judgementNote).toBeInTheDocument();
    expect(judgementNote).toHaveTextContent(/may be wrong/i);
    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Ask about this issue' })).not.toBeInTheDocument();
    expect(screen.getByText('1 test citizen')).toBeInTheDocument();
  });

  it('copies the issue’s own link', async () => {
    const user = userEvent.setup();
    openAt('/projects/p1/issues/CZ-001');
    expect(await screen.findByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.queryByText('Your confirmed reading of clause 10 in Prepare blocks these citizens.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mark/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByRole('button', { name: 'Link copied' })).toBeInTheDocument();
    expect(screen.getAllByRole('status').some((line) => line.textContent === 'Link copied')).toBe(true);
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/projects/p1/issues/CZ-001`);
  });

  it('says how to copy the link by hand when the browser refuses, on its own line below the title', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Not allowed'));
    openAt('/projects/p1/issues/CZ-001');
    await user.click(await screen.findByRole('button', { name: 'Copy link' }));
    const line = await screen.findByText("Couldn't copy the link. Copy it from the address bar.");
    expect(line).toHaveAttribute('role', 'status');
    expect(line).toHaveClass('col-span-2');
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it('holds Ask back when the clause is gone, since the AI has no clause to answer from', async () => {
    const user = userEvent.setup();
    vi.mocked(getIssue).mockResolvedValue(ok({ ...DETAILS['CZ-001']!, clause: null }));
    openAt('/projects/p1/issues/CZ-001');
    await user.click(await screen.findByRole('button', { name: 'Ask AI' }));
    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Why?');
    const ask = screen.getByRole('button', { name: 'Ask' });
    expect(ask).toBeDisabled();
    expect(ask).toHaveAccessibleDescription('This clause is no longer in the policy.');
  });

  it('ties each answer to its question, drops it when a new question goes, and brings it into view', async () => {
    const before = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    const scrolled = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: scrolled, configurable: true, writable: true });
    try {
      const user = userEvent.setup();
      vi.mocked(askAboutIssue).mockResolvedValueOnce(ok({ answer: 'Bob could, at a counter.', clauseIds: ['10'] }));
      openAt('/projects/p1/issues/CZ-001');
      await user.click(await screen.findByRole('button', { name: 'Ask AI' }));
      const box = screen.getByRole('textbox', { name: 'Your question' });
      await user.type(box, 'Who could claim?');
      await user.click(screen.getByRole('button', { name: 'Ask' }));
      const answer = await screen.findByText('Bob could, at a counter.');
      const block = answer.closest('[aria-live="polite"]') as HTMLElement;
      expect(block).not.toBeNull();
      expect(within(block).getByText('You asked')).toBeInTheDocument();
      expect(within(block).getByText('Who could claim?')).toBeInTheDocument();
      expect(scrolled.mock.contexts.some((element) => (element as Element).contains(answer))).toBe(true);

      const next = deferred<Result<IssueAnswer>>();
      vi.mocked(askAboutIssue).mockReturnValueOnce(next.promise);
      await user.clear(box);
      await user.type(box, 'And Kong?');
      await user.click(screen.getByRole('button', { name: 'Ask' }));
      expect(screen.queryByText('Bob could, at a counter.')).not.toBeInTheDocument();
      next.settle(fail('The AI service is busy.'));
      expect(await screen.findByText("We couldn't get an answer: The AI service is busy. Try asking again.")).toBeInTheDocument();
      expect(screen.queryByText('Bob could, at a counter.')).not.toBeInTheDocument();
      expect(screen.queryByText('You asked')).not.toBeInTheDocument();
    } finally {
      if (before) Object.defineProperty(Element.prototype, 'scrollIntoView', before);
      else Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  it('holds Ask back while the box is empty and while a question is with the AI, then shows the answer as the AI’s', async () => {
    const user = userEvent.setup();
    const pending = deferred<Result<IssueAnswer>>();
    vi.mocked(askAboutIssue).mockReturnValue(pending.promise);
    openAt('/projects/p1/issues/CZ-001');
    await user.click(await screen.findByRole('button', { name: 'Ask AI' }));
    const box = screen.getByRole('textbox', { name: 'Your question' });
    expect(box).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Ask' })).toBeDisabled();
    expect(screen.getByText('Write a question first.')).toBeInTheDocument();
    await user.type(box, 'Who could still claim at a counter?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(screen.getByText('Thinking about your question')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(askAboutIssue).toHaveBeenCalledOnce();
    expect(askAboutIssue).toHaveBeenCalledWith('p1', 'CZ-001', 'Who could still claim at a counter?');
    pending.settle(ok({ answer: 'Bob could, if clause 10 allowed a counter.', clauseIds: ['10'] }));
    const answer = await screen.findByText('Bob could, if clause 10 allowed a counter.');
    expect(answer.closest('[role="group"]')).toHaveAccessibleName('Suggested by AI');
    expect(screen.getByText('Based on clause 10')).toBeInTheDocument();
    expect(screen.queryByText('Thinking about your question')).not.toBeInTheDocument();
    expect(context.reload).toHaveBeenCalledOnce();
  });

  it('puts a failed answer in a plain sentence, but shows a budget kind failure without wrapping it', async () => {
    const user = userEvent.setup();
    vi.mocked(askAboutIssue).mockResolvedValueOnce(fail('The AI budget for this app is used up.'));
    openAt('/projects/p1/issues/CZ-001');
    await user.click(await screen.findByRole('button', { name: 'Ask AI' }));
    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Why?');
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText("We couldn't get an answer: The AI budget for this app is used up. Try asking again.")).toBeInTheDocument();
    expect(context.reload).toHaveBeenCalledOnce();
    vi.mocked(askAboutIssue).mockResolvedValueOnce(fail(BUDGET, 'budget'));
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(BUDGET)).toBeInTheDocument();
    expect(screen.queryByText(/We couldn't get an answer/)).not.toBeInTheDocument();
  });

  it('keeps a question with the issue it was typed for', async () => {
    const user = userEvent.setup();
    openAt('/projects/p1/issues/CZ-001');
    await user.click(await screen.findByRole('button', { name: 'Ask AI' }));
    await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'Who is blocked?');
    await user.click(screen.getByRole('link', { name: /CZ-002/ }));
    await screen.findByRole('heading', { level: 2, name: JUDGEMENT.title });
    expect(screen.getByRole('button', { name: 'Ask AI' })).toHaveAttribute('aria-expanded', 'false');
    await user.click(screen.getByRole('button', { name: 'Ask AI' }));
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveValue('');
    await user.click(screen.getByRole('link', { name: /CZ-001/ }));
    await screen.findByRole('heading', { level: 2, name: CRITICAL.title });
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveValue('Who is blocked?');
  });

  it("says why an issue can't be opened", async () => {
    openAt('/projects/p1/issues/CZ-404');
    expect(await screen.findByText('This issue no longer exists.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Issue CZ-404' })).toBeInTheDocument();
  });

  it('shows the Locked line before any test and asks the API nothing', async () => {
    context = { ...context, steps: { ...context.steps, issues: 'locked' } };
    openAt('/projects/p1/issues');
    expect(await screen.findByText('Run a test to unlock.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Go to / })).toBeInTheDocument();
    expect(listIssues).not.toHaveBeenCalled();
  });

  it('opens the report from the empty state', async () => {
    const user = userEvent.setup();
    vi.mocked(listIssues).mockResolvedValue(ok({ issues: [] }));
    const router = openAt('/projects/p1/issues');
    await user.click(await screen.findByRole('button', { name: 'Open What we did not test' }));
    expect(router.state.location.pathname).toBe('/projects/p1/report');
    expect(router.state.location.search).toBe('?section=what-we-did-not-test');
    expect(screen.getByText('Report page')).toBeInTheDocument();
  });

  it('opens Refine with every open issue from the one batch button, without opening Refine per issue', async () => {
    const router = openAt('/projects/p1/issues');
    await userEvent.click(await screen.findByRole('button', { name: 'Fix all open issues (2)' }));
    expect(router.state.location.pathname).toBe('/projects/p1/refine');
    expect(router.state.location.state).toEqual({ amend: ['CZ-001', 'CZ-002'] });
    expect(screen.getByText('Refine page')).toBeInTheDocument();
  });

  it('hides the fix panel once a fix has been retested, since the next step is Report', async () => {
    const counts = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };
    const project = context.project;
    const v2 = { ...project.versions[0]!, number: 2 };
    context = { ...context, project: { ...project, versions: [...project.versions, v2], retests: [{ fromVersion: 1, toVersion: 2, transitions: [], newIssueKeys: [], counts }] } };
    openAt('/projects/p1/issues');
    expect(await screen.findByRole('heading', { level: 2, name: CRITICAL.title })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Decide what to fix' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Fix all/ })).not.toBeInTheDocument();
  });
});
