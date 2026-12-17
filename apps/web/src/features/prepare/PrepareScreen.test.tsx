import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PolicyModel, PolicyVersion, Question } from '@civic/core';
import { PrepareScreen, type PrepareScreenProps } from './PrepareScreen';

const SCANNED = 'This PDF looks like a scan. Please upload a PDF with selectable text.';
const AI_NOTE = 'Confirming uses AI.';

const OPEN: Question[] = [
  { id: 'Q3', clauseId: '3', text: 'What date does "before mid-December" mean?', proposedReading: 'By 15 December 2026.' },
  { id: 'Q4', clauseId: '4', text: 'Does "without children" mean no children under 18?' },
];

/** A four-clause reading: a rule from the document, no rule, and two clauses with the given questions. */
function model(questions: Question[] = OPEN): PolicyModel {
  return {
    family: 'household_cash_aid',
    clauses: [
      { id: '1', text: '1. Households earning below RM5,000 qualify.', page: 1 },
      { id: '2', text: '2. This policy is issued by the Ministry.', page: 1 },
      { id: '3', text: '3. Acknowledge before mid-December 2026.', page: 2 },
      { id: '4', text: '4. Single adults without children receive RM100.', page: 2 },
    ],
    readings: [
      { clauseId: '1', status: 'rule', plainSummary: 'Households under RM5,000 a month qualify.', quotes: ['below RM5,000'], ruleIds: ['R1'] },
      { clauseId: '2', status: 'no_rule', plainSummary: 'Says who issued the policy.', quotes: [], ruleIds: [] },
      { clauseId: '3', status: 'unclear', plainSummary: 'The deadline date is unclear.', quotes: ['before mid-December'], ruleIds: [] },
      { clauseId: '4', status: 'rule', plainSummary: 'Single adults get RM100.', quotes: ['without children'], ruleIds: ['R4'] },
    ],
    rules: [
      { id: 'R1', clauseId: '1', quote: 'below RM5,000', source: 'document', kind: 'eligibility', category: 'Household', conditions: [{ field: 'householdIncome', op: '<', value: 5000 }] },
      { id: 'R4', clauseId: '4', quote: 'without children', source: 'officer', kind: 'eligibility', category: 'Single', conditions: [{ field: 'eligibleChildren', op: '==', value: 0 }] },
    ],
    questions,
  };
}

/** Version 1 of the reading, changed by the given fields. */
function version(fields: Partial<PolicyVersion> = {}): PolicyVersion {
  return { number: 1, model: model(), editedClauseIds: [], ...fields };
}

/** Every question answered with the given kind. */
function answeredAll(kind: 'confirm' | 'not_sure'): PolicyVersion {
  return version({ model: model(OPEN.map((question): Question => ({ ...question, answer: { kind } }))) });
}

/** The screen's props with a finished, unconfirmed reading and spy handlers, changed by the given fields. */
function props(fields: Partial<PrepareScreenProps> = {}): PrepareScreenProps {
  return {
    version: version(),
    job: { state: 'idle' },
    onAnswer: vi.fn(),
    onDraftChange: vi.fn(),
    onConfirm: vi.fn(),
    onFile: vi.fn(),
    onRetry: vi.fn(),
    canRetry: true,
    onNext: vi.fn(),
    ...fields,
  };
}

/** Finds a summary metric's value by its whole words, such as "4 identified" (the number is set apart in the strip). */
function metric(words: string) {
  return within(screen.getByRole('region', { name: 'Interpretation summary' })).getByText((_, element) => element?.tagName === 'DD' && element.textContent === words);
}

/** The persistent footer with progress and Confirm & continue. */
function footer() {
  return within(screen.getByRole('region', { name: 'Confirm the interpretation' }));
}

/** The reading job's status line. */
function status() {
  return within(screen.getByRole('region', { name: 'Reading status' }));
}

/** The original document viewer. */
function viewer() {
  return within(screen.getByRole('region', { name: 'Original document' }));
}

describe('PrepareScreen: summary and tabs', () => {
  it('counts clauses identified, rules extracted and open questions straight off the reading', () => {
    render(<PrepareScreen {...props()} />);
    expect(metric('4 identified')).toBeInTheDocument();
    expect(metric('2 extracted')).toBeInTheDocument();
    expect(metric('2 questions')).toHaveTextContent('2 questions');
    expect(screen.queryByText('Verify how Civic Zero understands your policy.')).not.toBeInTheDocument();
  });

  it('notes clauses the reader never managed to read, apart from the questions count', () => {
    const base = model();
    const unread = { ...base, readings: base.readings.map((r) => (r.clauseId === '2' ? { ...r, status: 'unclear' as const, quotes: [], ruleIds: [] } : r)) };
    render(<PrepareScreen {...props({ version: version({ model: unread }) })} />);
    expect(metric('4 identified')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Interpretation summary' })).getByText('1 could not be read')).toBeInTheDocument();
    expect(metric('2 questions')).toBeInTheDocument();
  });

  it('opens on Needs attention while questions are open, and switches tabs by click and arrow keys', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen {...props()} />);
    const attention = screen.getByRole('tab', { name: 'Needs attention (2)' });
    expect(attention).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Needs attention (2)' })).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'All clauses' }));
    expect(screen.getByRole('tab', { name: 'All clauses' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('article', { name: /^Clause \d$/ })).toHaveLength(4);
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Extracted rules' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Extracted rules' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(attention).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'All clauses' })).toHaveAttribute('tabindex', '-1');
  });

  it('opens on All clauses when nothing needs attention', () => {
    render(<PrepareScreen {...props({ version: answeredAll('confirm') })} />);
    expect(screen.getByRole('tab', { name: 'All clauses' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Needs attention (0)' })).toHaveAttribute('aria-selected', 'false');
  });

  it('says calmly when the reader asked no questions', async () => {
    render(<PrepareScreen {...props({ version: version({ model: model([]) }) })} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Needs attention (0)' }));
    expect(screen.getByText('Nothing needs your attention')).toBeInTheDocument();
    expect(footer().getByText('No questions to resolve')).toBeInTheDocument();
  });
});

describe('PrepareScreen: clarifications as decisions', () => {
  it('frames the first open question as a decision with its place, clause, context and choices', () => {
    render(<PrepareScreen {...props()} />);
    const card = within(screen.getByRole('article', { name: OPEN[0]!.text }));
    expect(card.getByText('Clarification 1 of 2')).toBeInTheDocument();
    expect(card.getByText('Clause 3 · Page 2')).toBeInTheDocument();
    expect(card.getByRole('heading', { level: 3, name: OPEN[0]!.text })).toBeInTheDocument();
    expect(card.getByText('The deadline date is unclear.')).toBeInTheDocument();
    expect(card.getByText('Why this matters')).toBeInTheDocument();
    expect(card.getByRole('radio', { name: 'Accept the proposed reading' })).toHaveAccessibleDescription('By 15 December 2026.');
    expect(card.getByRole('radio', { name: 'Write my own reading' })).not.toBeChecked();
    expect(card.getByRole('radio', { name: 'Not sure' })).not.toBeChecked();
    expect(card.getByRole('button', { name: 'Save and continue' })).toHaveAccessibleDescription('Choose an answer first.');
  });

  it('says why the answer matters with the rules already read from the clause', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen {...props()} />);
    await user.click(screen.getByRole('button', { name: /^2\s*Clause 4/ }));
    const card = within(screen.getByRole('article', { name: OPEN[1]!.text }));
    expect(card.getByText('Clarification 2 of 2')).toBeInTheDocument();
    expect(card.getByText('Your answer decides how the test run applies this rule:')).toBeInTheDocument();
    expect(card.getByText('Who qualifies (Single): eligible children exactly 0.')).toBeInTheDocument();
    // No proposed reading, so nothing to accept.
    expect(card.queryByRole('radio', { name: 'Accept the proposed reading' })).not.toBeInTheDocument();
  });

  it('saves "Not sure" as not_sure, never as a firm reading, and says it stays uncertain', async () => {
    const onAnswer = vi.fn();
    const user = userEvent.setup();
    render(<PrepareScreen {...props({ onAnswer })} />);
    const card = within(screen.getByRole('article', { name: OPEN[0]!.text }));
    const notSure = card.getByRole('radio', { name: 'Not sure' });
    expect(notSure).toHaveAccessibleDescription(/stays marked as uncertain.*unclear instead of as a firm rule/);
    await user.click(notSure);
    await user.click(card.getByRole('button', { name: 'Save and continue' }));
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith('Q3', { kind: 'not_sure' });
  });

  it('moves on to the next open clarification once the answer is saved, and focuses it', async () => {
    const user = userEvent.setup();
    const view = props();
    const { rerender } = render(<PrepareScreen {...view} />);
    const card = within(screen.getByRole('article', { name: OPEN[0]!.text }));
    await user.click(card.getByRole('radio', { name: 'Accept the proposed reading' }));
    await user.click(card.getByRole('button', { name: 'Save and continue' }));
    const saved = model([{ ...OPEN[0]!, answer: { kind: 'confirm' } }, OPEN[1]!]);
    rerender(<PrepareScreen {...view} version={version({ model: saved })} />);
    const next = screen.getByRole('article', { name: OPEN[1]!.text });
    expect(next).toHaveFocus();
    expect(within(next).getByText('Clarification 2 of 2')).toBeInTheDocument();
    expect(within(next).getByRole('button', { name: 'Save answer' })).toBeInTheDocument();
    expect(footer().getByText('1 of 2 questions resolved')).toBeInTheDocument();
  });

  it('keeps focus in "Write my own reading" while typing on the next clarification after a save', async () => {
    const user = userEvent.setup();
    const view = props();
    const { rerender } = render(<PrepareScreen {...view} />);
    const first = within(screen.getByRole('article', { name: OPEN[0]!.text }));
    await user.click(first.getByRole('radio', { name: 'Accept the proposed reading' }));
    await user.click(first.getByRole('button', { name: 'Save and continue' }));
    rerender(<PrepareScreen {...view} version={version({ model: model([{ ...OPEN[0]!, answer: { kind: 'confirm' } }, OPEN[1]!]) })} />);
    const next = within(screen.getByRole('article', { name: OPEN[1]!.text }));
    await user.click(next.getByRole('radio', { name: 'Write my own reading' }));
    const box = next.getByRole('textbox', { name: 'What does this clause mean?' });
    await user.click(box);
    await user.keyboard('Only single adults with no children');
    expect(box).toHaveFocus();
    expect(box).toHaveValue('Only single adults with no children');
  });

  it('stays on the clarification and shows why when the save is refused', () => {
    render(<PrepareScreen {...props({ answerError: { questionId: 'Q3', message: 'This question no longer exists.' } })} />);
    const card = within(screen.getByRole('article', { name: OPEN[0]!.text }));
    expect(card.getByRole('alert')).toHaveTextContent('This question no longer exists.');
  });

  it('takes the officer’s own reading, holding the save until words are written, and reports unsaved words', async () => {
    const onAnswer = vi.fn();
    const onDraftChange = vi.fn();
    const user = userEvent.setup();
    render(<PrepareScreen {...props({ onAnswer, onDraftChange })} />);
    const card = within(screen.getByRole('article', { name: OPEN[0]!.text }));
    await user.click(card.getByRole('radio', { name: 'Write my own reading' }));
    expect(card.getByRole('button', { name: 'Save and continue' })).toHaveAccessibleDescription('Write what this clause means first.');
    await user.type(card.getByRole('textbox', { name: 'What does this clause mean?' }), '  By 1 December.  ');
    expect(onDraftChange).toHaveBeenCalledWith('Q3', 'By 1 December.');
    await user.click(card.getByRole('button', { name: 'Save and continue' }));
    expect(onAnswer).toHaveBeenCalledWith('Q3', { kind: 'clarify', text: 'By 1 December.' });
  });

  it('keeps answers marked Not sure traceable: in the list, the footer, the strip and the clause card', async () => {
    const notSure = model([{ ...OPEN[0]!, answer: { kind: 'not_sure' } }, { ...OPEN[1]!, answer: { kind: 'confirm' } }]);
    render(<PrepareScreen {...props({ version: version({ model: notSure }) })} />);
    expect(footer().getByText('2 of 2 questions resolved')).toBeInTheDocument();
    expect(footer().getByText('· 1 answered Not sure, shown as Unclear in the test')).toBeInTheDocument();
    expect(footer().getByRole('button', { name: 'Confirm & continue' })).not.toHaveAccessibleDescription(/AI/);
    expect(within(screen.getByRole('region', { name: 'Interpretation summary' })).getByText('1 answered Not sure, shown as Unclear in the test')).toBeInTheDocument();
    const clause3 = within(screen.getByRole('article', { name: 'Clause 3' }));
    expect(clause3.getByText('Answered Not sure')).toBeInTheDocument();
    expect(clause3.getByText('Not sure. The test shows this clause as Unclear.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Needs attention (0)' }));
    expect(screen.getByRole('heading', { name: 'All questions resolved' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'All clarifications' })).getByText('Answered Not sure')).toBeInTheDocument();
  });

  it('keeps the officer’s answers on record once confirmed, with Not sure shown as Unclear in the test', async () => {
    const notSure = model([{ ...OPEN[0]!, answer: { kind: 'not_sure' } }, { ...OPEN[1]!, answer: { kind: 'clarify', text: 'No children at all.' } }]);
    render(<PrepareScreen {...props({ version: version({ model: notSure, confirmedAt: '2026-12-06T02:00:00.000Z' }) })} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Needs attention (0)' }));
    const record = within(screen.getByRole('region', { name: 'Your answers' }));
    expect(record.getByText('Not sure. The test shows this clause as Unclear.')).toBeInTheDocument();
    expect(record.getByText('No children at all.')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });
});

describe('PrepareScreen: clause cards, rules and the original document', () => {
  it('draws each clause in four layers without repeating the policy text', async () => {
    render(<PrepareScreen {...props()} />);
    await userEvent.click(screen.getByRole('tab', { name: 'All clauses' }));
    const card = within(screen.getByRole('article', { name: 'Clause 1' }));
    expect(card.getByRole('heading', { level: 3, name: 'Clause 1' })).toBeInTheDocument();
    expect(card.getByText('Page 1')).toBeInTheDocument();
    expect(card.getByText('Sets a rule')).toBeInTheDocument();
    expect(card.getByText('Households under RM5,000 a month qualify.')).toBeInTheDocument();
    expect(card.getByText('Household income')).toBeInTheDocument();
    expect(card.getByText('Under RM5,000')).toHaveClass('tabular-nums');
    expect(card.getByText('From the document')).toBeInTheDocument();
    expect(card.getByRole('button', { name: 'View original passage' })).toBeInTheDocument();
    expect(card.queryByText('1. Households earning below RM5,000 qualify.')).not.toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Clause 4' })).getByText('From your answer')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Clause 2' })).getByText('No rule')).toBeInTheDocument();
  });

  it('confirms an interpretation through its question, and edits one in its clarification', async () => {
    const onAnswer = vi.fn();
    const user = userEvent.setup();
    render(<PrepareScreen {...props({ onAnswer })} />);
    await user.click(screen.getByRole('tab', { name: 'All clauses' }));
    const clause3 = within(screen.getByRole('article', { name: 'Clause 3' }));
    expect(clause3.getByText('By 15 December 2026.')).toBeInTheDocument();
    await user.click(clause3.getByRole('button', { name: 'Confirm interpretation' }));
    expect(onAnswer).toHaveBeenCalledWith('Q3', { kind: 'confirm' });
    // Clause 4's question proposes nothing, so only Edit interpretation is offered.
    const clause4 = within(screen.getByRole('article', { name: 'Clause 4' }));
    expect(clause4.queryByRole('button', { name: 'Confirm interpretation' })).not.toBeInTheDocument();
    await user.click(clause4.getByRole('button', { name: 'Edit interpretation' }));
    expect(screen.getByRole('tab', { name: 'Needs attention (2)' })).toHaveAttribute('aria-selected', 'true');
    const card = screen.getByRole('article', { name: OPEN[1]!.text });
    expect(card).toHaveFocus();
    expect(within(card).getByRole('radio', { name: 'Write my own reading' })).toBeChecked();
    expect(within(card).getByRole('textbox', { name: 'What does this clause mean?' })).toBeInTheDocument();
    // The API refuses longer answers. Long words are kept and refused with the reason, never cut.
    const own = within(card).getByRole('textbox', { name: 'What does this clause mean?' });
    fireEvent.change(own, { target: { value: 'a'.repeat(1001) } });
    expect(own).toHaveValue('a'.repeat(1001));
    expect(within(card).getByText('Your reading is too long: 1,001 characters. Shorten it to 1,000 or fewer.')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /^Save/ })).toBeDisabled();
    fireEvent.change(own, { target: { value: 'a'.repeat(1000) } });
    expect(within(card).getByRole('button', { name: /^Save/ })).toBeEnabled();
  });

  it('lists the extracted rules with their clause, fields and the words they rest on', async () => {
    render(<PrepareScreen {...props()} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Extracted rules' }));
    const rules = within(screen.getByRole('list', { name: 'Extracted rules' })).getAllByRole('listitem');
    expect(rules).toHaveLength(2);
    expect(within(rules[0]!).getByText('From clause 1')).toBeInTheDocument();
    expect(within(rules[0]!).getByText('below RM5,000')).toBeInTheDocument();
    expect(within(rules[1]!).getByText('Exactly 0')).toBeInTheDocument();
  });

  it('turns the document to the clause and highlights the words its reading relied on', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen {...props()} />);
    expect(viewer().getByRole('combobox', { name: 'Go to page' })).toHaveValue('1');
    const card = within(screen.getByRole('article', { name: OPEN[0]!.text }));
    await user.click(card.getByRole('button', { name: 'View original passage' }));
    expect(viewer().getByRole('combobox', { name: 'Go to page' })).toHaveValue('2');
    const mark = viewer().getByText('before mid-December');
    expect(mark.tagName).toBe('MARK');
    expect(mark.closest('p')).toHaveAttribute('data-focused', 'true');
    await user.selectOptions(viewer().getByRole('combobox', { name: 'Go to page' }), '1');
    expect(viewer().getByText('1. Households earning below RM5,000 qualify.')).toBeInTheDocument();
  });

  it('zooms the document out, back to 100% and in, and hides it to give the review the full width', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen {...props()} />);
    await user.click(viewer().getByRole('button', { name: 'Zoom in' }));
    expect(viewer().getByRole('button', { name: 'Reset zoom, now 115%' })).toHaveTextContent('115%');
    await user.click(viewer().getByRole('button', { name: 'Reset zoom, now 115%' }));
    await user.click(viewer().getByRole('button', { name: 'Zoom out' }));
    expect(viewer().getByRole('button', { name: 'Reset zoom, now 90%' })).toBeInTheDocument();
    await user.click(viewer().getByRole('button', { name: 'Hide document' }));
    expect(screen.queryByRole('region', { name: 'Original document' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show document' }));
    expect(screen.getByRole('region', { name: 'Original document' })).toBeInTheDocument();
  });

  it('asks before replacing the policy file, because the reading and answers are cleared', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen {...props()} />);
    await user.click(screen.getByRole('button', { name: 'Replace the policy file' }));
    const ask = screen.getByRole('group', { name: 'Replace the policy document?' });
    expect(within(ask).getByText(
      'The reading, your answers and every later step of this policy check are cleared. Civic Zero reads the document so you can review its interpretation.',
    )).toBeInTheDocument();
    await user.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Replace the policy file' })).toHaveFocus();
  });
});

describe('PrepareScreen: confirmation footer and reading states', () => {
  it('holds Confirm & continue back with its reason while questions are open, beside the progress', () => {
    render(<PrepareScreen {...props()} />);
    expect(footer().getByText('0 of 2 questions resolved')).toBeInTheDocument();
    const confirm = footer().getByRole('button', { name: 'Confirm & continue' });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAccessibleDescription('Answer the 2 questions first.');
  });

  it('lets Confirm run once every question has an answer, with no note that it uses AI', async () => {
    const onConfirm = vi.fn();
    const { unmount } = render(<PrepareScreen {...props({ version: answeredAll('not_sure'), onConfirm })} />);
    const confirm = footer().getByRole('button', { name: 'Confirm & continue' });
    expect(confirm).not.toHaveAccessibleDescription(/AI/);
    expect(screen.queryByText(AI_NOTE)).not.toBeInTheDocument();
    await userEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledOnce();
    unmount();
    render(<PrepareScreen {...props({ version: answeredAll('confirm') })} />);
    expect(screen.queryByText(AI_NOTE)).not.toBeInTheDocument();
  });

  it('holds Confirm while an answer is chosen but not saved, naming the clause', () => {
    render(<PrepareScreen {...props({ version: answeredAll('confirm'), unsavedClauses: ['4'] })} />);
    expect(footer().getByRole('button', { name: 'Confirm & continue' })).toHaveAccessibleDescription('Save or clear your answer for clause 4 first.');
  });

  it('holds Confirm and the answers while a timed-out Confirm is checked', async () => {
    render(<PrepareScreen {...props({ version: answeredAll('not_sure'), confirming: true, stillConfirming: true })} />);
    expect(footer().getByRole('button', { name: 'Confirm & continue' })).toHaveAccessibleDescription('Still confirming the reading…');
    await userEvent.click(screen.getByRole('tab', { name: 'All clauses' }));
    await userEvent.click(within(screen.getByRole('article', { name: 'Clause 3' })).getByRole('button', { name: 'Change answer' }));
    expect(screen.getByRole('radio', { name: 'Not sure' })).toBeDisabled();
  });

  it('shows the confirmation record and the way on once the reading is confirmed', async () => {
    const onNext = vi.fn();
    const confirmed = version({ confirmedAt: '2026-12-06T02:00:00.000Z' });
    render(<PrepareScreen {...props({ version: confirmed, confirmedWhat: 'Confirmed the reading of version 1', onNext })} />);
    expect(footer().getByText(/Confirmed the reading of version 1/)).toBeInTheDocument();
    expect(footer().queryByRole('button', { name: 'Confirm & continue' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Replace the policy file' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm interpretation' })).not.toBeInTheDocument();
    await userEvent.click(footer().getByRole('button', { name: 'Go to Population' }));
    expect(onNext).toHaveBeenCalledOnce();
  });

  it('shows the reading under way with StageLoader, with Confirm held until it finishes', () => {
    render(
      <PrepareScreen
        {...props({
          version: null,
          pdfName: 'skas-2026.pdf',
          job: { state: 'running', line: 'Read 1 of 13 clauses', counts: { read: 1, total: 13, again: false } },
        })}
      />,
    );
    expect(status().getByRole('status')).toHaveTextContent('Read 1 of 13 clauses');
    expect(screen.getAllByText('Read 1 of 13 clauses')).toHaveLength(1);
    expect(footer().getByRole('button', { name: 'Confirm & continue' })).toHaveAccessibleDescription('Wait for the reading to finish.');
    expect(screen.getByRole('heading', { name: 'Reading your policy document' })).toBeInTheDocument();
    expect(screen.getByText('1 / 13 clauses analysed')).toBeInTheDocument();
    expect(screen.getByText('8%')).toBeInTheDocument();
  });

  it('shows an inline StageLoader above the review while reading a replacement policy', () => {
    render(<PrepareScreen {...props({ pdfName: 'skas-v2.pdf', job: { state: 'running', line: 'Read 4 of 8 clauses', counts: { read: 4, total: 8, again: false } } })} />);
    expect(screen.getByRole('heading', { name: 'Reading replacement policy' })).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Review the interpretation' })).toBeInTheDocument();
  });

  it('says why a reading stopped, with Try again that says reading again uses AI', async () => {
    const onRetry = vi.fn();
    const failed = { type: 'failed' as const, kind: 'ai_failed', message: 'The AI service is busy.' };
    render(<PrepareScreen {...props({ version: null, job: { state: 'failed', failed }, onRetry })} />);
    expect(status().getByText('The reading stopped: The AI service is busy.')).toBeInTheDocument();
    expect(screen.getByText('Nothing has been read yet.')).toBeInTheDocument();
    const tryAgain = status().getByRole('button', { name: 'Try again' });
    expect(tryAgain).toHaveAccessibleDescription('Civic Zero reads the document so you can review its interpretation.');
    await userEvent.click(tryAgain);
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('offers Try again on a failed reading only when there is a file to send again, or nothing read to replace', () => {
    const failed = { type: 'failed' as const, kind: 'connection_lost', message: 'The live link to the reading broke.' };
    const { unmount } = render(<PrepareScreen {...props({ job: { state: 'failed', failed }, canRetry: false })} />);
    expect(status().queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace the policy file' })).toBeInTheDocument();
    unmount();
    render(<PrepareScreen {...props({ version: null, job: { state: 'failed', failed }, canRetry: false })} />);
    expect(status().getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('offers the upload right here when no policy document has been uploaded', async () => {
    const onFile = vi.fn();
    const { container } = render(<PrepareScreen {...props({ version: null, onFile })} />);
    expect(screen.getByText('No policy document yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Drop your policy document here/ })).toBeInTheDocument();
    expect(screen.queryByText(/Go to the Dashboard/)).not.toBeInTheDocument();
    const pdf = new File(['%PDF-1.7'], 'policy.pdf', { type: 'application/pdf' });
    await userEvent.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, pdf);
    expect(onFile).toHaveBeenCalledWith(pdf);
    expect(footer().getByRole('button', { name: 'Confirm & continue' })).toHaveAccessibleDescription('Upload a policy document first.');
  });

  it('asks before leaving with an unsaved answer', async () => {
    const onLeave = vi.fn();
    render(<PrepareScreen {...props({ leave: { clauseIds: ['4'], onLeave, onStay: vi.fn() } })} />);
    const ask = screen.getByRole('group', { name: 'Leave without saving?' });
    expect(within(ask).getByText("Your answer for clause 4 isn't saved.")).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole('button', { name: 'Leave without saving' }));
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it('shows a refused scan with the drop zone again, which takes a new PDF', async () => {
    const onFile = vi.fn();
    const { container } = render(<PrepareScreen {...props({ version: null, uploadError: SCANNED, onFile })} />);
    expect(screen.getByText(SCANNED)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Drop your policy document here/ })).toBeInTheDocument();
    expect(screen.getByText('Civic Zero reads the document so you can review its interpretation.')).toBeInTheDocument();
    const pdf = new File(['%PDF-1.7'], 'policy.pdf', { type: 'application/pdf' });
    await userEvent.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, pdf);
    expect(onFile).toHaveBeenCalledWith(pdf);
  });

  it("refuses an unsupported file from its own picker with Home's line, and accepts .docx, .txt, and .md", async () => {
    const onFile = vi.fn();
    const { container } = render(<PrepareScreen {...props({ version: null, uploadError: SCANNED, onFile })} />);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(input, new File(['png'], 'scan.png', { type: 'image/png' }), { applyAccept: false });
    expect(onFile).not.toHaveBeenCalled();
    expect(screen.getByText('Choose a PDF, DOCX, TXT, or Markdown policy file.')).toBeInTheDocument();
    const supported = [
      new File(['docx'], 'policy.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
      new File(['notes'], 'policy.txt', { type: 'text/plain' }),
      new File(['# Policy'], 'policy.md', { type: 'text/markdown' }),
    ];
    for (const file of supported) {
      await userEvent.upload(input, file);
      expect(onFile).toHaveBeenCalledWith(file);
    }
    expect(onFile).toHaveBeenCalledTimes(supported.length);
  });

  it('shows the AI notice once when a policy reading is displayed, and not on the empty upload pane', () => {
    const notice = 'Answers are written by AI and may be wrong. Check the clause in the original policy.';
    const { rerender } = render(<PrepareScreen {...props()} />);
    expect(screen.getAllByText(notice)).toHaveLength(1);
    rerender(<PrepareScreen {...props({ version: null })} />);
    expect(screen.queryByText(notice)).not.toBeInTheDocument();
  });
});
