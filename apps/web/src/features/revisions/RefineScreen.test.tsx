import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { fixtureCitizens, fixtureModel, runJourney, type FixSuggestion, type Issue, type PolicyVersion } from '@civic/core';
import { RefineScreen, type RefineScreenProps } from './RefineScreen';
import { wordingNow } from './routeTestKit';

const MODEL = fixtureModel(['app']);
const CLAUSE = MODEL.clauses.find((clause) => clause.id === '10')!;
const NEW_TEXT = 'Recipients must acknowledge through the S Pay Global app or at an authorised counter.';

const ISSUE: Issue = {
  id: 'CZ-001', key: '10:step:acknowledge:channel', kind: 'no_route', severity: 'critical', type: 'confirmed',
  title: 'No way to acknowledge without the app', clauseId: '10', witnessIds: ['H2', 'H3'], firstSeenVersion: 1, status: 'open', history: [],
};

const WITNESSES = fixtureCitizens()
  .filter((citizen) => ISSUE.witnessIds.includes(citizen.id))
  .map((citizen) => ({ citizen, journey: runJourney(MODEL, 1, citizen) }));

const SUGGESTION: FixSuggestion = {
  issueId: 'CZ-001', clauseId: '10', newText: NEW_TEXT, expectedEffect: 'Bob can claim at a counter.',
  tradeoff: 'Counters need staff on hand.', suggestedIntents: ['add_route'], at: '2026-12-06T06:00:00.000Z',
};

/** Draws the Refine screen for CZ-001 on version 1, with these props changed. */
function renderRefine(change: Partial<RefineScreenProps> = {}) {
  const props: RefineScreenProps = {
    issue: ISSUE, clause: CLAUSE, baseVersion: 1, witnesses: WITNESSES, clauseText: () => undefined,
    suggestion: { status: 'idle' }, onSuggest: vi.fn(), onDismissSuggestion: vi.fn(), phase: { kind: 'draft' },
    onCreate: vi.fn(), onAnswer: vi.fn(), onRetest: vi.fn(), suiteSize: 7, ...change,
  };
  return { props, ...render(<RefineScreen {...props} />) };
}

/** Version 2 as the AI read it, with one question still open. */
function readVersion(answered = false): PolicyVersion {
  const question = { id: 'q1', clauseId: '10', text: 'Is an authorised counter any Welfare Department office?', proposedReading: 'Yes.' };
  const model = {
    ...MODEL,
    clauses: MODEL.clauses.map((clause) => (clause.id === '10' ? { ...clause, text: NEW_TEXT } : clause)),
    questions: [answered ? { ...question, answer: { kind: 'confirm' as const } } : question],
  };
  return { number: 2, model, intent: ['add_route'], editedClauseIds: ['10'] };
}

describe('RefineScreen', () => {
  it('shows version 1 beside an editable copy, marks the change as it is typed, and holds Create back until ready', async () => {
    const { props } = renderRefine();
    expect(screen.getByRole('heading', { level: 2, name: 'Change to clause 10' })).toBeInTheDocument();
    expect(screen.getByText('Version 1')).toBeInTheDocument();
    expect(wordingNow(screen.getByRole('figure', { name: 'Clause 10' }))).toBe(CLAUSE.text);
    const editor = screen.getByRole('textbox', { name: 'Your new wording' });
    expect(editor).toHaveValue(CLAUSE.text);
    const create = screen.getByRole('button', { name: 'Save as version 2 and retest' });
    expect(create).toBeDisabled();
    expect(create).toHaveAccessibleDescription(/Edit at least 1 clause.*Pick at least 1 intent/);
    expect(screen.queryByText(/uses AI/)).not.toBeInTheDocument();

    await userEvent.clear(editor);
    await userEvent.type(editor, NEW_TEXT);
    expect(screen.getByText('Version 1, your change marked')).toBeInTheDocument();
    expect(wordingNow(screen.getByRole('figure', { name: 'Clause 10' }))).toBe(NEW_TEXT);
    expect(create).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Add another way to complete a step' }));
    expect(create).toBeEnabled();
    await userEvent.click(create);
    expect(props.onCreate).toHaveBeenCalledWith(expect.objectContaining({ text: NEW_TEXT, intents: ['add_route'] }));
  }, 15_000); // types a whole clause key by key, which runs past the 5 s default when the full suite loads the machine

  it('asks the three intents, with an optional note', () => {
    renderRefine();
    const group = screen.getByRole('group', { name: 'What should this change do?' });
    expect(within(group).getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual([
      'Add another way to complete a step', 'Change who qualifies', 'Make the wording clearer',
    ]);
    expect(within(group).getByRole('textbox', { name: 'Note, if you want one' })).toBeInTheDocument();
  });

  it('keeps the editor usable while a suggestion is written, and holds Suggest a wording back', async () => {
    const { props } = renderRefine({ suggestion: { status: 'running' } });
    expect(screen.getByRole('status')).toHaveTextContent('Writing a suggestion for clause 10');
    expect(screen.getByRole('textbox', { name: 'Your new wording' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Suggest a wording' })).toBeDisabled();
    expect(screen.getByText('A suggestion is being written.')).toBeInTheDocument();
    expect(props.onSuggest).not.toHaveBeenCalled();
  });

  it('shows the suggestion marked against version 1 in place of the editor, and Use this wording fills it with the AI note and its effect', async () => {
    renderRefine({ suggestion: { status: 'shown', suggestion: SUGGESTION } });
    const shown = screen.getByRole('group', { name: /Suggested by AI/ });
    // Marked like every other change: the words version 1 loses struck through, the added words underlined.
    const marked = within(shown).getByText('Suggested wording, changes from version 1 marked').nextElementSibling as HTMLElement;
    expect(wordingNow(marked)).toBe(NEW_TEXT);
    expect(within(marked).getAllByRole('deletion').length).toBeGreaterThan(0);
    expect(within(marked).getAllByRole('insertion').length).toBeGreaterThan(0);
    // The marked suggestion holds every word of version 1, so the plain version 1 box isn't shown above it as well.
    expect(screen.queryByRole('figure', { name: 'Clause 10' })).not.toBeInTheDocument();
    expect(shown).toHaveTextContent('Expected effect: Bob can claim at a counter.');
    expect(shown).toHaveTextContent('Tradeoff: Counters need staff on hand.');
    expect(screen.queryByRole('textbox', { name: 'Your new wording' })).not.toBeInTheDocument();

    await userEvent.click(within(shown).getByRole('button', { name: 'Use this wording' }));
    expect(screen.getByRole('textbox', { name: 'Your new wording' })).toHaveValue(NEW_TEXT);
    expect(wordingNow(screen.getByRole('figure', { name: 'Clause 10' }))).toBe(NEW_TEXT);
    expect(screen.getByText('Edited from a suggestion by AI. Not approved yet.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Add another way to complete a step' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save as version 2 and retest' })).toBeEnabled();
    expect(screen.getByText('Bob can claim at a counter.')).toBeInTheDocument();
  });

  it('asks before the suggestion replaces words the officer typed', async () => {
    const { rerender, props } = renderRefine();
    const editor = screen.getByRole('textbox', { name: 'Your new wording' });
    await userEvent.type(editor, ' At a counter too.');
    rerender(<RefineScreen {...props} suggestion={{ status: 'shown', suggestion: SUGGESTION }} />);
    // The officer's own change stays in view beside the suggestion that would replace it.
    expect(screen.getByText('Version 1, your change marked')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Use this wording' }));
    const question = screen.getByRole('group', { name: 'Replace your wording with the suggestion?' });
    await userEvent.click(within(question).getByRole('button', { name: 'Use the suggestion' }));
    expect(screen.getByRole('textbox', { name: 'Your new wording' })).toHaveValue(NEW_TEXT);
  });

  it('asks before dismissing a suggestion', async () => {
    const { props } = renderRefine({ suggestion: { status: 'shown', suggestion: SUGGESTION } });
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    const question = screen.getByRole('group', { name: 'Dismiss this suggestion?' });
    expect(question).toHaveTextContent('You can press Suggest a wording again.');
    expect(props.onDismissSuggestion).not.toHaveBeenCalled();
    await userEvent.click(within(question).getByRole('button', { name: 'Dismiss the suggestion' }));
    expect(props.onDismissSuggestion).toHaveBeenCalledOnce();
  });

  it('shows a failed suggestion in the words it was given', () => {
    renderRefine({ suggestion: { status: 'failed', error: 'The AI budget for this app is used up. Raise CIVIC_SPEND_LIMIT_USD in .env to continue.' } });
    expect(screen.getByRole('status')).toHaveTextContent('The AI budget for this app is used up.');
  });

  it('asks before discarding the draft, and puts the clause back', async () => {
    const { props } = renderRefine();
    const editor = screen.getByRole('textbox', { name: 'Your new wording' });
    await userEvent.type(editor, ' Or at a counter.');
    expect(props.onUnsavedChange).toBeUndefined();
    await userEvent.click(screen.getByRole('button', { name: 'Discard draft' }));
    const question = screen.getByRole('group', { name: 'Discard your new wording for clause 10?' });
    expect(question).toHaveTextContent('Version 1 stays as it is.');
    expect(within(question).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await userEvent.click(within(question).getByRole('button', { name: 'Discard the draft' }));
    expect(screen.getByRole('textbox', { name: 'Your new wording' })).toHaveValue(CLAUSE.text);
  });

  it('moves focus to Suggest a wording when a discard brings the suggestion back in place of the editor', async () => {
    renderRefine({ suggestion: { status: 'shown', suggestion: SUGGESTION } });
    await userEvent.click(screen.getByRole('button', { name: 'Use this wording' }));
    await userEvent.click(screen.getByRole('button', { name: 'Discard draft' }));
    const question = screen.getByRole('group', { name: 'Discard your new wording for clause 10?' });
    await userEvent.click(within(question).getByRole('button', { name: 'Discard the draft' }));
    expect(screen.getByRole('button', { name: 'Use this wording' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Suggest a wording' })).toHaveFocus());
  });

  it('reports unsaved wording so leaving can ask first', async () => {
    const onUnsavedChange = vi.fn();
    renderRefine({ onUnsavedChange });
    expect(onUnsavedChange).toHaveBeenLastCalledWith(false);
    await userEvent.type(screen.getByRole('textbox', { name: 'Your new wording' }), ' Or at a counter.');
    expect(onUnsavedChange).toHaveBeenLastCalledWith(true);
  });

  it('shows the questions inline once read, moves focus to the first, and holds Retest until they are answered', () => {
    const { rerender, props } = renderRefine({ phase: { kind: 'reading', version: 2 } });
    expect(screen.getByRole('status')).toHaveTextContent('Reading version 2');
    rerender(<RefineScreen {...props} phase={{ kind: 'read', version: readVersion(), base: { number: 1, model: MODEL, confirmedAt: 'x', editedClauseIds: [] } }} />);
    const questions = screen.getByRole('region', { name: 'Questions about version 2' });
    const first = within(questions).getByText('Is an authorised counter any Welfare Department office?').closest('article');
    expect(first).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Retest version 2' })).toBeDisabled();
    expect(screen.getByText('Answer the questions first.')).toBeInTheDocument();
  });

  it('runs the retest once every question is answered', async () => {
    const { props } = renderRefine({ phase: { kind: 'read', version: readVersion(true) } });
    await userEvent.click(screen.getByRole('button', { name: 'Retest version 2' }));
    expect(props.onRetest).toHaveBeenCalledOnce();
  });

  it('says nothing about AI use when a Clarify or Not sure answer is applied at the retest', () => {
    const version = readVersion();
    const question = { ...version.model.questions[0]!, answer: { kind: 'not_sure' as const } };
    renderRefine({ phase: { kind: 'read', version: { ...version, model: { ...version.model, questions: [question] } } } });
    expect(screen.getByRole('button', { name: 'Retest version 2' })).toBeEnabled();
    expect(screen.queryByText(/uses AI/)).not.toBeInTheDocument();
  });

  it('offers Try again only when the retest itself stopped', () => {
    const stopped = 'The retest stopped: The server stopped. Press Try again.';
    const { rerender, props } = renderRefine({ phase: { kind: 'read', version: readVersion(true), error: { step: 'retesting', message: stopped } } });
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(screen.getByText(stopped)).toBeInTheDocument();
    const refused = "We couldn't apply your answer for clause 10. Please reword it and try again.";
    rerender(<RefineScreen {...props} phase={{ kind: 'read', version: readVersion(true), error: { step: 'confirming', message: refused } }} />);
    expect(screen.getByRole('button', { name: 'Retest version 2' })).toBeEnabled();
    expect(screen.getByText(refused)).toBeInTheDocument();
  });

  it('starts from the sent words when it opens while that version is read', () => {
    const sentDraft = { text: NEW_TEXT, intents: ['add_route' as const], note: '' };
    const sent = { edits: [{ clauseId: '10', newText: NEW_TEXT }], intents: ['add_route' as const] };
    const { rerender, props } = renderRefine({ phase: { kind: 'reading', version: 2, sent }, sentDraft });
    expect(wordingNow(screen.getByRole('figure', { name: 'Clause 10 · page 2 · version 1 to 2' }))).toBe(NEW_TEXT);
    rerender(<RefineScreen {...props} phase={{ kind: 'draft', error: "We couldn't read version 2: The AI took too long." }} />);
    expect(screen.getByRole('textbox', { name: 'Your new wording' })).toHaveValue(NEW_TEXT);
    expect(screen.getByRole('checkbox', { name: 'Add another way to complete a step' })).toBeChecked();
  });

  it('asks before leaving with unsaved words', async () => {
    const leave = { onLeave: vi.fn(), onStay: vi.fn() };
    renderRefine({ leave });
    const question = screen.getByRole('group', { name: 'Leave without saving?' });
    expect(question).toHaveTextContent("Your new wording for clause 10 isn't saved.");
    await userEvent.click(within(question).getByRole('button', { name: 'Leave without saving' }));
    expect(leave.onLeave).toHaveBeenCalledOnce();
  });

  it('lets the officer browse, search, add, edit, reset and remove clauses in the same version', async () => {
    const otherClauses = MODEL.clauses.filter((candidate) => candidate.id !== CLAUSE.id);
    const clause4 = otherClauses.find((candidate) => candidate.id === '4')!;
    const { props } = renderRefine({ otherClauses });

    const addTrigger = screen.getByRole('button', { name: new RegExp(`Add clause \\(${otherClauses.length} available\\)`) });
    await userEvent.click(addTrigger);

    const picker = screen.getByRole('region', { name: 'Add clauses to version 2' });
    const search = within(picker).getByRole('searchbox', { name: 'Search policy clauses' });
    await userEvent.type(search, '4');
    await userEvent.click(within(picker).getByRole('button', { name: 'Add clause 4 to this version' }));
    expect(within(picker).getByRole('button', { name: 'Remove clause 4 from this version' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(picker).getByRole('button', { name: 'Done' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Change to clauses 10 and 4' })).toBeInTheDocument();
    const extraEditor = screen.getByRole('textbox', { name: 'Your new wording for clause 4' });
    expect(extraEditor).toHaveValue(clause4.text);

    await userEvent.clear(extraEditor);
    await userEvent.type(extraEditor, 'Households under RM5,000 qualify.');
    expect(screen.getByText('1 clause modified')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Change who qualifies' }));
    expect(screen.getByText('1 intent chosen')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save as version 2 and retest' }));

    expect(props.onCreate).toHaveBeenCalledWith(expect.objectContaining({
      primaryChanged: false,
      intents: ['change_eligibility'],
      extraEdits: [{ clauseId: '4', original: clause4.text, text: 'Households under RM5,000 qualify.' }],
    }));

    await userEvent.click(screen.getByRole('button', { name: 'Reset wording for clause 4' }));
    expect(extraEditor).toHaveValue(clause4.text);

    await userEvent.click(screen.getByRole('button', { name: 'Remove clause 4' }));
    expect(screen.queryByRole('textbox', { name: 'Your new wording for clause 4' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Change to clause 10' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /Add clause/ })).toHaveFocus());
  });

  it('supports adding multiple clauses in one sweep without closing the clause picker', async () => {
    const baseOthers = MODEL.clauses.filter((candidate) => candidate.id !== CLAUSE.id);
    const firstExtra = baseOthers[0]!;
    const secondExtra = { id: '12', text: 'Applicants must report household changes within 14 days.', page: 3 };
    const otherClauses = [firstExtra, secondExtra];
    renderRefine({ otherClauses });

    await userEvent.click(screen.getByRole('button', { name: /Add clause/ }));
    const picker = screen.getByRole('region', { name: 'Add clauses to version 2' });

    await userEvent.click(within(picker).getByRole('button', { name: `Add clause ${firstExtra.id} to this version` }));
    await userEvent.click(within(picker).getByRole('button', { name: `Add clause ${secondExtra.id} to this version` }));

    expect(screen.getByRole('textbox', { name: `Your new wording for clause ${firstExtra.id}` })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: `Your new wording for clause ${secondExtra.id}` })).toBeInTheDocument();
    expect(screen.getByText('3 clauses in draft · none modified yet')).toBeInTheDocument();
  });

  it('does not seed an unrelated clause from a multi-clause draft sent for another clause', () => {
    const otherClauses = MODEL.clauses.filter((candidate) => candidate.id !== CLAUSE.id);
    const clause4 = otherClauses.find((candidate) => candidate.id === '4')!;
    const sentDraft = {
      primaryClauseId: '4',
      text: 'Edited clause 4.',
      intents: ['change_eligibility' as const],
      note: '',
      primaryChanged: true,
      extraEdits: [{ clauseId: '3', original: 'Old 3.', text: 'Edited 3.' }],
    };
    const sent = {
      edits: [{ clauseId: '4', newText: 'Edited clause 4.' }, { clauseId: '3', newText: 'Edited 3.' }],
      intents: ['change_eligibility' as const],
    };
    const { rerender, props } = renderRefine({
      otherClauses: [clause4],
      phase: { kind: 'reading', version: 2, sent },
      sentDraft,
    });
    rerender(<RefineScreen {...props} phase={{ kind: 'draft' }} />);
    expect(screen.getByRole('textbox', { name: 'Your new wording' })).toHaveValue(CLAUSE.text);
  });

  it('shows each changed clause once, its change marked, with the title, when reading a multi-clause change', () => {
    const otherClauses = MODEL.clauses.filter((candidate) => candidate.id !== CLAUSE.id);
    const sent = {
      edits: [
        { clauseId: '10', newText: NEW_TEXT },
        { clauseId: '4', newText: 'Households under RM5,000 qualify.' },
      ],
      intents: ['add_route' as const],
    };
    renderRefine({ otherClauses, phase: { kind: 'reading', version: 2, sent } });
    expect(screen.getByRole('heading', { level: 2, name: 'Change to clauses 10 and 4' })).toBeInTheDocument();
    expect(wordingNow(screen.getByRole('figure', { name: 'Clause 10 · page 2 · version 1 to 2' }))).toBe(NEW_TEXT);
    expect(wordingNow(screen.getByRole('figure', { name: /^Clause 4 .* version 1 to 2$/ }))).toBe('Households under RM5,000 qualify.');
    expect(screen.getAllByRole('figure')).toHaveLength(2);
  });

  it('shows the inline StageLoader progression while reading, confirming, and retesting a revision', () => {
    const { rerender, props } = renderRefine({ phase: { kind: 'reading', version: 2 } });
    expect(screen.getByRole('heading', { name: 'Preparing version 2' })).toBeInTheDocument();
    expect(screen.getByText('Reading the revised clauses')).toBeInTheDocument();
    expect(screen.getByText('Replaying all 7 test citizens (deterministic)')).toBeInTheDocument();

    rerender(<RefineScreen {...props} phase={{ kind: 'read', version: readVersion(true), step: 'confirming' }} />);
    expect(screen.getByRole('heading', { name: 'Retesting version 2' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Confirming version 2');
    expect(screen.getByText('55%')).toBeInTheDocument();

    rerender(<RefineScreen {...props} phase={{ kind: 'read', version: readVersion(true), step: 'retesting' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Replaying 7 test citizens on version 2');
    expect(screen.getByText('82%')).toBeInTheDocument();
  });

  it('shows the AI notice once on the Refine screen', () => {
    renderRefine();
    expect(
      screen.getAllByText('Answers are written by AI and may be wrong. Check the clause in the original policy.'),
    ).toHaveLength(1);
  });
});
