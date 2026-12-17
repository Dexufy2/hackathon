import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fail, fixtureCitizens, fixtureModel, ok,
  type AmendmentDraft, type Issue, type PolicyVersion, type ProjectResponse as Project,
} from '@civic/core';
import { approveAmendments, startAmendments } from '@services/revisionApi';
import { approvalOf, verificationSteps } from './batchFacts';
import { forgetJob } from './jobMemory';
import { RefineRoute } from './RefineRoute';
import { fakeBrowser, openStep, openStream, realBrowser, shell } from './routeTestKit';

// Step 5's batch loop end to end in the browser, with every service mocked and the job streams driven by hand: click 1
// arrives from Issues with the issues to fix, one amendment job drafts them, the review cards show, and click 2
// approves and verifies the new version, following the job's real stages, then opens Results by itself.

vi.mock('@services/issueApi', () => ({ getIssue: vi.fn(), startFix: vi.fn(), markIssueFixed: vi.fn(), listIssues: vi.fn(), askAboutIssue: vi.fn() }));
vi.mock('@services/revisionApi', () => ({
  startVersion: vi.fn(), retestVersion: vi.fn(), decideChange: vi.fn(), startAmendments: vi.fn(), approveAmendments: vi.fn(),
}));
vi.mock('@services/policyApi', () => ({ answerQuestion: vi.fn(), confirmReading: vi.fn() }));
vi.mock('@services/runApi', () => ({ startTestRun: vi.fn(), getRun: vi.fn(), startDiscovery: vi.fn() }));

const MODEL = fixtureModel(['app']);
const CLAUSE_10 = MODEL.clauses.find((clause) => clause.id === '10')!;
const CLAUSE_4 = MODEL.clauses.find((clause) => clause.id === '4')!;
const NEW_10 = `${CLAUSE_10.text.replace('in the S Pay Global app', 'in the S Pay Global app or at an authorised counter')}`;
const NEW_4 = `${CLAUSE_4.text} Staff may verify income from payslips.`;
const V1: PolicyVersion = { number: 1, model: MODEL, confirmedAt: '2026-12-06T01:00:00.000Z', editedClauseIds: [] };

function issue(id: string, clauseId: string, severity: Issue['severity'] = 'critical'): Issue {
  return {
    id, key: `${clauseId}:${id}`, kind: 'no_route', severity, type: 'confirmed', title: `Issue ${id} on clause ${clauseId}`, clauseId,
    witnessIds: ['H2', 'H3'], firstSeenVersion: 1, status: 'open', history: [{ version: 1, status: 'new' }],
  };
}

const ISSUES = [issue('CZ-001', '10'), issue('CZ-002', '10'), issue('CZ-003', '4', 'medium')];

const DRAFT: AmendmentDraft = {
  baseVersion: 1, issueIds: ['CZ-001', 'CZ-002', 'CZ-003'], intents: ['add_route'], unaddressedIssueIds: [], at: '2026-12-06T02:00:00.000Z',
  amendments: [
    { clauseId: '4', originalText: CLAUSE_4.text, newText: NEW_4, addressesIssueIds: ['CZ-003'], rationale: 'Keeps the income limit and adds a check.' },
    { clauseId: '10', originalText: CLAUSE_10.text, newText: NEW_10, addressesIssueIds: ['CZ-001', 'CZ-002'], rationale: 'Adds a counter route for both issues.', tradeoff: 'Counters need staff on the acknowledgement days.' },
  ],
};

function projectWith(change: Partial<Project> = {}): Project {
  return {
    id: 'p1', name: 'SKAS 2026 example', createdAt: '2026-12-06T00:00:00.000Z', isExample: true,
    versions: [V1], suite: fixtureCitizens(), runs: [], issues: ISSUES, retests: [], aiLog: [], approvals: [], ...change,
  };
}

const NO_COUNTS = { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 };

/** The project once version 2 (clause 10 changed) is retested, plus any later versions, each retested in turn. */
function retestedProject(...later: PolicyVersion[]): Project {
  const versions = [V1, { number: 2, model: MODEL, editedClauseIds: ['10'], confirmedAt: '2026-12-06T03:00:00.000Z' }, ...later];
  const retests = versions.slice(1).map((version) => ({ fromVersion: version.number - 1, toVersion: version.number, transitions: [], newIssueKeys: [], counts: NO_COUNTS }));
  return projectWith({ versions, retests });
}

configure({ asyncUtilTimeout: 4000 });

beforeEach(() => {
  fakeBrowser();
  forgetJob('amend', 'p1');
  forgetJob('approve', 'p1');
});
afterEach(realBrowser);

describe('batch Refine', { timeout: 20000 }, () => {
  it('drafts coordinated amendments once on arrival from Issues, then shows the review pre-populated', async () => {
    shell.saved = projectWith();
    vi.mocked(startAmendments).mockResolvedValue(ok({ jobId: 'amend-1' }));
    openStep('refine', <RefineRoute />, {}, { amend: ['CZ-001', 'CZ-002', 'CZ-003'] });
    expect(await screen.findByRole('heading', { level: 2, name: 'Drafting coordinated amendments' })).toBeInTheDocument();
    await waitFor(() => expect(startAmendments).toHaveBeenCalledOnce());
    expect(startAmendments).toHaveBeenCalledWith('p1', ['CZ-001', 'CZ-002', 'CZ-003']);

    shell.saved = projectWith({ amendmentDraft: DRAFT });
    openStream().send({ type: 'done', data: DRAFT });
    expect(await screen.findByRole('heading', { level: 2, name: 'Version 1 → Version 2 · Draft' })).toBeInTheDocument();
    // 3 issues on 2 clauses give 2 coordinated amendments, not 3 rewrites.
    expect(screen.getByText('2 proposed clause amendments addressing 3 issues')).toBeInTheDocument();
    expect(startAmendments).toHaveBeenCalledOnce();
  });

  it('reuses a stored draft for the same issues on the same version, with no new AI call', async () => {
    shell.saved = projectWith({ amendmentDraft: DRAFT });
    openStep('refine', <RefineRoute />, {}, { amend: ['CZ-003', 'CZ-002', 'CZ-001'] });
    expect(await screen.findByRole('heading', { level: 2, name: 'Version 1 → Version 2 · Draft' })).toBeInTheDocument();
    expect(startAmendments).not.toHaveBeenCalled();
  });

  it('draws one review card per clause with Include, the addressed issues, both wordings and the reason, and no intent boxes', async () => {
    shell.saved = projectWith({ amendmentDraft: DRAFT });
    openStep('refine', <RefineRoute />);
    const card = (await screen.findByRole('heading', { level: 3, name: 'Clause 10' })).closest('article')!;
    expect(within(card).getByRole('switch', { name: 'Include the amendment to clause 10' })).toBeChecked();
    expect(within(card).getByRole('list', { name: 'Addresses CZ-001 and CZ-002' })).toBeInTheDocument();
    expect(within(card).getByText('Original wording')).toBeInTheDocument();
    expect(within(card).getByText('Proposed wording')).toBeInTheDocument();
    expect(card.querySelector('ins')).toHaveTextContent(/Added: .*authorised counter/);
    expect(within(card).getByText('Reason for amendment')).toBeInTheDocument();
    expect(within(card).getByText('Adds a counter route for both issues.')).toBeInTheDocument();
    expect(within(card).getByText('2 test citizens are affected by the issues this fixes')).toBeInTheDocument();
    expect(within(card).getByText('Trade-off')).toBeInTheDocument();
    expect(within(card).getByText('Counters need staff on the acknowledgement days.')).toBeInTheDocument();
    expect(within(card).getByText('Suggested by AI')).toBeInTheDocument();
    expect(within(card).getByText('Not approved yet')).toBeInTheDocument();
    expect(within(card).queryByText('Check before approving')).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Add another way to complete a step' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save as version/ })).not.toBeInTheDocument();
    // The review offers Back to Issues and Approve only: no way off to write the amendments by hand.
    expect(screen.getByRole('link', { name: 'Back to Issues' })).toHaveAttribute('href', '/projects/p1/issues');
    expect(screen.queryByRole('link', { name: 'Write amendments manually' })).not.toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: 'View supporting evidence' }));
    expect(within(card).getByText('Issue CZ-001 on clause 10')).toBeInTheDocument();
    expect(within(card).getAllByText('Affects 2 test citizens')).toHaveLength(2);
  });

  it('shows a "Note:" sentence in the AI reason as a caution to check before approving', async () => {
    const [clause4, clause10] = DRAFT.amendments;
    const noted = { ...clause10!, rationale: 'Adds a counter route for both issues. Note: clause 4 may still block the same people.' };
    shell.saved = projectWith({ amendmentDraft: { ...DRAFT, amendments: [clause4!, noted] } });
    openStep('refine', <RefineRoute />);
    const card = (await screen.findByRole('heading', { level: 3, name: 'Clause 10' })).closest('article')!;
    expect(within(card).getByText('Adds a counter route for both issues.')).toBeInTheDocument();
    expect(within(card).getByText('Check before approving')).toBeInTheDocument();
    expect(within(card).getByText('Clause 4 may still block the same people.')).toBeInTheDocument();
    expect(within(card).queryByText(/Note:/)).not.toBeInTheDocument();
    expect(within(card).getByText('2 test citizens are affected by the issues this fixes')).toBeInTheDocument();
    expect(within(card).getByText('Counters need staff on the acknowledgement days.')).toBeInTheDocument();
  });

  it('approves the included, edited amendments with one press, follows each verification stage, then opens Results', async () => {
    shell.saved = projectWith({ amendmentDraft: DRAFT });
    vi.mocked(approveAmendments).mockResolvedValue(ok({ jobId: 'approve-1' }));
    const router = openStep('refine', <RefineRoute />);
    const card4 = (await screen.findByRole('heading', { level: 3, name: /^Clause 4/ })).closest('article')!;
    await userEvent.click(within(card4).getByRole('switch', { name: 'Include the amendment to clause 4' }));
    expect(within(card4).getByText('Left out of this version')).toBeInTheDocument();
    const card10 = screen.getByRole('heading', { level: 3, name: /^Clause 10/ }).closest('article')!;
    await userEvent.click(within(card10).getByRole('button', { name: 'Edit wording' }));
    const editor = within(card10).getByRole('textbox', { name: 'Wording for clause 10' });
    await userEvent.type(editor, ' Help is free.');
    expect(screen.getByText('1 of 2 amendments included')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Approve Version 2 & retest' }));
    expect(approveAmendments).toHaveBeenCalledWith('p1', { edits: [{ clauseId: '10', newText: `${NEW_10} Help is free.` }] });
    expect(await screen.findByRole('heading', { level: 2, name: 'Verifying Version 2' })).toBeInTheDocument();
    const stream = openStream();
    stream.send({ type: 'progress', message: 'Saving the revised policy version.', data: { stage: 'save' } });
    stream.send({ type: 'progress', message: 'Replaying the original test citizens and synthetic population.', data: { stage: 'replay' } });
    const replay = screen.getByText('Replay original population & citizen scenarios').closest('[data-stage-step]')!;
    expect(replay).toHaveAttribute('data-stage-step', 'replay');
    expect(screen.getByText('Replaying the original test citizens and synthetic population.')).toBeInTheDocument();

    shell.saved = projectWith({
      versions: [V1, { number: 2, model: MODEL, editedClauseIds: ['10'], confirmedAt: '2026-12-06T03:00:00.000Z' }],
      retests: [{ fromVersion: 1, toVersion: 2, transitions: [], newIssueKeys: [], counts: { fixed: 0, still_broken: 0, side_effect: 0, intended_change: 0, still_works: 0, unchanged_other: 0 } }],
    });
    stream.send({ type: 'done', data: { version: 2, needsAnswers: false } });
    expect(await screen.findByText('The retest screen')).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ freshRetest: true });
  });

  it('keeps the officer on the review with the reason when the approval is refused', async () => {
    shell.saved = projectWith({ amendmentDraft: DRAFT });
    vi.mocked(approveAmendments).mockResolvedValue(fail('The policy changed since these amendments were proposed. Ask for new amendments.'));
    openStep('refine', <RefineRoute />);
    await userEvent.click(await screen.findByRole('button', { name: 'Approve Version 2 & retest' }));
    expect(await screen.findByText('Verification stopped: The policy changed since these amendments were proposed. Ask for new amendments.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Version 1 → Version 2 · Draft' })).toBeInTheDocument();
  });

  it('can not approve with every amendment left out', async () => {
    shell.saved = projectWith({ amendmentDraft: DRAFT });
    openStep('refine', <RefineRoute />);
    await userEvent.click(await screen.findByRole('switch', { name: 'Include the amendment to clause 4' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Include the amendment to clause 10' }));
    expect(screen.getByRole('button', { name: 'Approve Version 2 & retest' })).toBeDisabled();
    expect(screen.getByText('Include at least one amendment to approve.')).toBeInTheDocument();
  });

  it('offers the batch fix from an empty Refine, and opens Issues to choose', async () => {
    shell.saved = projectWith();
    vi.mocked(startAmendments).mockResolvedValue(ok({ jobId: 'amend-2' }));
    openStep('refine', <RefineRoute />);
    expect(screen.getByRole('heading', { level: 2, name: 'No amendments proposed yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Issues' })).toHaveAttribute('href', '/projects/p1/issues');
    expect(screen.queryByRole('button', { name: /Fix all critical issues/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fix all open issues (3)' }));
    expect(startAmendments).toHaveBeenCalledWith('p1', ['CZ-001', 'CZ-002', 'CZ-003']);
    expect(await screen.findByRole('heading', { level: 2, name: 'Drafting coordinated amendments' })).toBeInTheDocument();
    openStream().send({ type: 'failed', message: 'The AI took too long.', kind: 'timeout' });
    expect(await screen.findByText("We couldn't draft the amendments: The AI took too long.")).toBeInTheDocument();
  });

  it('says the version is retested, shows what it changed, and offers Results and Report, with no fix button', () => {
    shell.saved = retestedProject();
    openStep('refine', <RefineRoute />);
    expect(screen.getByRole('heading', { level: 2, name: 'Version 2 is retested' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'No amendments proposed yet' })).not.toBeInTheDocument();
    expect(screen.getByText('Clause 10 changed in version 2. See what the change fixed on Results, then write it up on Report.')).toBeInTheDocument();
    expect(screen.getByRole('figure', { name: /^Clause 10 .* version 1 to 2$/ })).toBeInTheDocument();
    const bar = screen.getByRole('region', { name: 'Next step' });
    expect(within(bar).getByRole('link', { name: 'Back to Issues' })).toHaveAttribute('href', '/projects/p1/issues');
    expect(within(bar).getByRole('link', { name: 'See results' })).toHaveAttribute('href', '/projects/p1/retest');
    expect(within(bar).queryByRole('link', { name: 'Change a clause yourself' })).not.toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Go to Report' })).toHaveAttribute('href', '/projects/p1/report');
    expect(within(bar).queryByRole('button', { name: 'Save & retest' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit clause 10' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /^Fix all/ })).not.toBeInTheDocument();
  });

  it('edits a clause in place, keeps it with Done, then saves it as version 3 and retests it', async () => {
    shell.saved = retestedProject();
    vi.mocked(approveAmendments).mockResolvedValue(ok({ jobId: 'approve-officer' }));
    const router = openStep('refine', <RefineRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit clause 10' }));
    const box = screen.getByRole('textbox', { name: 'New wording for clause 10' });
    expect(box).toHaveValue(CLAUSE_10.text);
    expect(box).toHaveFocus();
    await userEvent.type(box, ' Help is free.');
    const bar = screen.getByRole('region', { name: 'Next step' });
    expect(within(bar).queryByRole('button', { name: 'Save & retest' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('textbox', { name: 'New wording for clause 10' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit clause 10' })).toHaveFocus();
    expect(screen.getByText('Edited, not saved')).toBeInTheDocument();
    expect(screen.getByRole('figure', { name: 'Clause 10 · version 2, your edit marked' }).querySelector('ins')).toHaveTextContent('Added: Help is free.');
    expect(within(bar).getByText('1 clause edited. Saving makes version 3 and retests it.')).toBeInTheDocument();

    // A box left open holds Save & retest back until Done.
    await userEvent.click(screen.getByRole('button', { name: 'Edit clause 10' }));
    expect(within(bar).getByRole('button', { name: 'Save & retest' })).toBeDisabled();
    expect(within(bar).getByText('Press Done on each open clause before you save.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));

    await userEvent.click(within(bar).getByRole('button', { name: 'Save & retest' }));
    expect(approveAmendments).toHaveBeenCalledWith('p1', { edits: [{ clauseId: '10', newText: `${CLAUSE_10.text} Help is free.` }], officer: true });
    expect(await screen.findByRole('heading', { level: 2, name: 'Verifying Version 3' })).toBeInTheDocument();
    shell.saved = retestedProject({ number: 3, model: MODEL, editedClauseIds: ['10'], confirmedAt: '2026-12-06T04:00:00.000Z' });
    openStream().send({ type: 'done', data: { version: 3, needsAnswers: false } });
    // The leave guard never holds the move to Results once Save & retest started.
    expect(await screen.findByText('The retest screen')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/p1/retest');
  });

  it('asks before Cancel throws typed words away, and shows a problem line for empty wording', async () => {
    shell.saved = retestedProject();
    openStep('refine', <RefineRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit clause 10' }));
    const box = screen.getByRole('textbox', { name: 'New wording for clause 10' });
    await userEvent.clear(box);
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Write the new wording, or press Cancel to keep it as it is.')).toBeInTheDocument();
    expect(box).toHaveAttribute('aria-invalid', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Discard your changes?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(box).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('textbox', { name: 'New wording for clause 10' })).not.toBeInTheDocument();
    expect(screen.queryByText('Edited, not saved')).not.toBeInTheDocument();

    // Untouched wording closes with no question and keeps no edit.
    await userEvent.click(screen.getByRole('button', { name: 'Edit clause 10' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Discard your changes?')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'New wording for clause 10' })).not.toBeInTheDocument();
  });

  it('undoes a kept edit after asking, which takes Save & retest away', async () => {
    shell.saved = retestedProject();
    openStep('refine', <RefineRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit clause 10' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'New wording for clause 10' }), ' Help is free.');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    const bar = screen.getByRole('region', { name: 'Next step' });
    expect(within(bar).getByRole('button', { name: 'Save & retest' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Undo your edit to clause 10' }));
    expect(screen.getByText('Undo your edit?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo edit' }));
    expect(screen.queryByText('Edited, not saved')).not.toBeInTheDocument();
    expect(within(bar).queryByRole('button', { name: 'Save & retest' })).not.toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Go to Report' })).toHaveAttribute('data-variant', 'default');
  });

  it('asks before leaving with a kept edit not saved', async () => {
    shell.saved = retestedProject();
    const router = openStep('refine', <RefineRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit clause 10' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'New wording for clause 10' }), ' Help is free.');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await userEvent.click(screen.getByRole('link', { name: 'See results' }));
    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects/p1/refine');
    await userEvent.click(screen.getByRole('button', { name: 'Leave without saving' }));
    expect(await screen.findByText('The retest screen')).toBeInTheDocument();
  });

  it('keeps the edit and says why when Save & retest can not start', async () => {
    shell.saved = retestedProject();
    vi.mocked(approveAmendments).mockResolvedValue(fail('Another job is running.'));
    openStep('refine', <RefineRoute />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit clause 10' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'New wording for clause 10' }), ' Help is free.');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save & retest' }));
    expect(await screen.findByText('Verification stopped: Another job is running.')).toBeInTheDocument();
    expect(screen.getByText('Edited, not saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save & retest' })).toBeEnabled();
  });

  it('ignores a draft made against an older version', () => {
    shell.saved = projectWith({ amendmentDraft: { ...DRAFT, baseVersion: 0 } });
    openStep('refine', <RefineRoute />);
    expect(screen.getByRole('heading', { level: 2, name: 'No amendments proposed yet' })).toBeInTheDocument();
  });

  it('shows the AI notice once on the proposed amendments review screen', () => {
    shell.saved = projectWith({ amendmentDraft: DRAFT });
    openStep('refine', <RefineRoute />);
    expect(
      screen.getAllByText('Answers are written by AI and may be wrong. Check the clause in the original policy.'),
    ).toHaveLength(1);
  });
});

describe('batchFacts', () => {
  it('sends only the included amendments, with trimmed wording', () => {
    expect(approvalOf(DRAFT, { '4': { included: false, text: NEW_4 }, '10': { included: true, text: `  ${NEW_10}  ` } })).toEqual({
      edits: [{ clauseId: '10', newText: NEW_10 }],
    });
  });

  it('marks the stages before the latest one done, it active, and the rest pending', () => {
    expect(verificationSteps('issues', false).map((step) => [step.id, step.state])).toEqual([
      ['save', 'done'], ['validate', 'done'], ['replay', 'done'], ['issues', 'active'], ['regressions', 'pending'], ['impact', 'pending'],
    ]);
    expect(verificationSteps('impact', true).every((step) => step.state === 'done')).toBe(true);
    expect(verificationSteps(undefined, false).every((step) => step.state === 'pending')).toBe(true);
  });
});
