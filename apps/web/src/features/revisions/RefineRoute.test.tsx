import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fixtureCitizens, fixtureModel, ok, runJourney,
  type AiCall, type Issue, type PolicyModel, type PolicyVersion, type Project, type RetestResult,
} from '@civic/core';
import { getIssue, startFix } from '@services/issueApi';
import { answerQuestion, confirmReading } from '@services/policyApi';
import { retestVersion, startVersion } from '@services/revisionApi';
import { RefineRoute } from './RefineRoute';
import { fakeBrowser, openStep, openStream, realBrowser, shell } from './routeTestKit';

// Every service is mocked and EventSource is a fake the test drives, so no test ever calls the AI or saves a version.
vi.mock('@services/issueApi', () => ({ getIssue: vi.fn(), startFix: vi.fn(), markIssueFixed: vi.fn(), listIssues: vi.fn(), askAboutIssue: vi.fn() }));
vi.mock('@services/revisionApi', () => ({ startVersion: vi.fn(), retestVersion: vi.fn(), decideChange: vi.fn() }));
vi.mock('@services/policyApi', () => ({ answerQuestion: vi.fn(), confirmReading: vi.fn() }));
vi.mock('@services/runApi', () => ({ startTestRun: vi.fn(), getRun: vi.fn(), startDiscovery: vi.fn() }));

const SUITE = fixtureCitizens();
const MODEL = fixtureModel(['app']);
const CLAUSE = MODEL.clauses.find((clause) => clause.id === '10')!;
const NEW_TEXT = 'Recipients must acknowledge through the S Pay Global app or at an authorised counter.';
const QUESTION = { id: 'q1', clauseId: '10', text: 'Is an authorised counter any Welfare Department office?', proposedReading: 'Yes.' };

const ISSUE: Issue = {
  id: 'CZ-001', key: '10:step:acknowledge:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
  title: 'No way to acknowledge without the app', clauseId: '10', witnessIds: ['H2', 'H3'], firstSeenVersion: 1, status: 'open', history: [],
};

/** Version 1, confirmed. */
const V1: PolicyVersion = { number: 1, model: MODEL, confirmedAt: '2026-12-06T01:00:00.000Z', editedClauseIds: [] };

/** Version 2 with the new wording, as the AI read it: unconfirmed, with these questions. */
function version2(questions: PolicyModel['questions'], confirmedAt?: string): PolicyVersion {
  const model = { ...MODEL, clauses: MODEL.clauses.map((clause) => (clause.id === '10' ? { ...clause, text: NEW_TEXT } : clause)), questions };
  return { number: 2, model, intent: ['add_route'], editedClauseIds: ['10'], ...(confirmedAt ? { confirmedAt } : {}) };
}

/** A project on version 1 with CZ-001 open. */
function projectWith(change: Partial<Project> = {}): Project {
  return {
    id: 'p1', name: 'SKAS 2026 example', createdAt: '2026-12-06T00:00:00.000Z', isExample: true,
    versions: [V1], suite: SUITE, runs: [], issues: [ISSUE], retests: [], aiLog: [], approvals: [], ...change,
  };
}

/** One logged AI call of this cost. */
function call(id: string, costUsd: number): AiCall {
  return { id, purpose: 'fix', modelId: 'm', inputTokens: 1, outputTokens: 1, latencyMs: 1, costUsd, output: null, at: '' };
}

const RETEST = { fromVersion: 1, toVersion: 2, transitions: [], newIssueKeys: [], counts: {} } as unknown as RetestResult;

// The flow tests chain several fake jobs and reloads; under a full parallel run they need more than the 1 s default.
configure({ asyncUtilTimeout: 4000 });

beforeEach(() => {
  fakeBrowser();
  vi.mocked(getIssue).mockResolvedValue(ok({
    issue: ISSUE, clause: CLAUSE,
    witnesses: SUITE.filter((citizen) => ISSUE.witnessIds.includes(citizen.id)).map((citizen) => ({ citizen, journey: runJourney(MODEL, 1, citizen) })),
  }));
});
afterEach(realBrowser);

/** Types the new wording, ticks the first intent and presses Create version 2 and retest. */
async function createVersion2() {
  const editor = await screen.findByRole('textbox', { name: 'Your new wording' });
  await userEvent.clear(editor);
  await userEvent.click(editor);
  await userEvent.paste(NEW_TEXT);
  await userEvent.click(screen.getByRole('checkbox', { name: 'Add another way to complete a step' }));
  await userEvent.click(screen.getByRole('button', { name: 'Create version 2 and retest' }));
}

describe('RefineRoute', { timeout: 20000 }, () => {
  it('says what unlocks the step while it is locked', () => {
    shell.saved = projectWith({ issues: [] });
    openStep('refine', <RefineRoute />, { refine: 'locked' });
    expect(screen.getByRole('heading', { level: 2, name: 'Refine' })).toBeInTheDocument();
    expect(screen.getByText('Find an issue to unlock.')).toBeInTheDocument();
  });

  it('says no issue is chosen when every issue is fixed', () => {
    shell.saved = projectWith({ issues: [{ ...ISSUE, status: 'fixed' }] });
    openStep('refine', <RefineRoute />);
    expect(screen.getByText('No issue chosen. Open an issue and press Suggest a fix.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Issues' })).toHaveAttribute('href', '/projects/p1/issues');
  });

  it('opens the issue in the address and says which clause is changing', async () => {
    shell.saved = projectWith();
    openStep('refine?issue=CZ-001', <RefineRoute />);
    expect(await screen.findByRole('textbox', { name: 'Your new wording' })).toHaveValue(CLAUSE.text);
    expect(screen.getByRole('heading', { level: 2, name: 'Change to clause 10' })).toBeInTheDocument();
    expect(getIssue).toHaveBeenCalledWith('p1', 'CZ-001');
    await waitFor(() => expect(shell.setStatusLine).toHaveBeenLastCalledWith('Changing clause 10 for CZ-001'));
    expect(screen.getByText('2 test citizens blocked at clause 10')).toBeInTheDocument();
  });

  it('shows a used-up AI budget from Suggest a wording in the API words, and what the call cost', async () => {
    shell.saved = projectWith();
    vi.mocked(startFix).mockResolvedValue(ok({ jobId: 'fix-1' }));
    openStep('refine', <RefineRoute />);
    await userEvent.click(await screen.findByRole('button', { name: 'Suggest a wording' }));
    expect(startFix).toHaveBeenCalledWith('p1', 'CZ-001');
    expect(screen.getByRole('button', { name: 'Suggest a wording' })).toBeDisabled();
    shell.saved = projectWith({ aiLog: [call('c1', 0.02)] });
    const budget = 'The AI budget for this app is used up (USD 20.00). Raise CIVIC_SPEND_LIMIT_USD in .env to continue.';
    openStream().send({ type: 'failed', message: budget, kind: 'budget' });
    expect(await screen.findByText(budget)).toBeInTheDocument();
    await waitFor(() => expect(shell.setRunCostUsd).toHaveBeenLastCalledWith(0.02, 'This suggestion'));
  });

  it('reads the new version, asks its questions inline, then confirms, retests once and opens Retest', async () => {
    shell.saved = projectWith();
    vi.mocked(startVersion).mockResolvedValue(ok({ jobId: 'version-1' }));
    openStep('refine', <RefineRoute />);
    await createVersion2();
    expect(startVersion).toHaveBeenCalledWith('p1', { edits: [{ clauseId: '10', newText: NEW_TEXT }], intents: ['add_route'] });
    const stream = openStream();
    stream.send({ type: 'progress', message: 'Reading 1 changed clause.' });
    expect(screen.getByText('Reading 1 changed clause.')).toBeInTheDocument();

    shell.saved = projectWith({ versions: [V1, version2([QUESTION])] });
    stream.send({ type: 'done', data: { version: 2 } });
    const questions = await screen.findByRole('region', { name: 'Questions about version 2' });
    expect(screen.getByRole('button', { name: 'Retest version 2' })).toBeDisabled();
    expect(confirmReading).not.toHaveBeenCalled();

    vi.mocked(answerQuestion).mockImplementation(async () => {
      shell.saved = projectWith({ versions: [V1, version2([{ ...QUESTION, answer: { kind: 'confirm' } }])] });
      return ok({ ...QUESTION, answer: { kind: 'confirm' } });
    });
    await userEvent.click(within(questions).getByRole('button', { name: "Yes, that's right" }));
    expect(answerQuestion).toHaveBeenCalledWith('p1', 'q1', { kind: 'confirm' });

    vi.mocked(confirmReading).mockImplementation(async () => {
      shell.saved = projectWith({ versions: [V1, version2([], '2026-12-06T02:00:00.000Z')] });
      return ok(shell.saved.versions[1]!);
    });
    vi.mocked(retestVersion).mockImplementation(async () => {
      shell.saved = { ...shell.saved, retests: [RETEST] };
      return ok(RETEST);
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Retest version 2' }));
    expect(await screen.findByText('The retest screen')).toBeInTheDocument();
    expect(confirmReading).toHaveBeenCalledOnce();
    expect(retestVersion).toHaveBeenCalledOnce();
    expect(retestVersion).toHaveBeenCalledWith('p1', 2);
  });

  it('goes straight on to confirm and retest when the reading asks nothing', async () => {
    shell.saved = projectWith();
    vi.mocked(startVersion).mockResolvedValue(ok({ jobId: 'version-1' }));
    vi.mocked(confirmReading).mockImplementation(async () => {
      shell.saved = projectWith({ versions: [V1, version2([], '2026-12-06T02:00:00.000Z')] });
      return ok(shell.saved.versions[1]!);
    });
    vi.mocked(retestVersion).mockResolvedValue(ok(RETEST));
    openStep('refine', <RefineRoute />);
    await createVersion2();
    shell.saved = projectWith({ versions: [V1, version2([])] });
    openStream().send({ type: 'done', data: { version: 2 } });
    expect(await screen.findByText('The retest screen')).toBeInTheDocument();
    expect(confirmReading).toHaveBeenCalledOnce();
    expect(retestVersion).toHaveBeenCalledOnce();
  });

  it('opens a version left unconfirmed straight into its questions, and never retests by itself', async () => {
    shell.saved = projectWith({ versions: [V1, version2([QUESTION])] });
    openStep('refine?issue=CZ-001', <RefineRoute />);
    expect(await screen.findByRole('region', { name: 'Questions about version 2' })).toBeInTheDocument();
    expect(screen.getByText('Clause 10 · page 2 · version 1')).toBeInTheDocument();
    expect(screen.getByText(NEW_TEXT)).toBeInTheDocument();
    expect(confirmReading).not.toHaveBeenCalled();
    expect(retestVersion).not.toHaveBeenCalled();
  });

  it("shows the API's refusal to read the version in its words, keeping the draft", async () => {
    shell.saved = projectWith();
    vi.mocked(startVersion).mockResolvedValue(ok({ jobId: 'version-1' }));
    openStep('refine', <RefineRoute />);
    await createVersion2();
    openStream().send({ type: 'failed', message: 'The AI took too long.', kind: 'ai_timeout' });
    expect(await screen.findByText("We couldn't read version 2: The AI took too long.")).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Your new wording' })).toHaveValue(NEW_TEXT);
  });
});
