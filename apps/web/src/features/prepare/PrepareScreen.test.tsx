import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PolicyModel, PolicyVersion, Question } from '@civic/core';
import { PrepareScreen, type PrepareScreenProps } from './PrepareScreen';

const SCANNED = 'This PDF looks like a scan. Please upload a PDF with selectable text.';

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

/** The reading check bar across the top. */
function bar() {
  return within(screen.getByRole('region', { name: 'Reading check' }));
}

describe('PrepareScreen', () => {
  it('holds Confirm back with its reason while questions are left', () => {
    const onConfirm = vi.fn();
    render(<PrepareScreen {...props({ onConfirm })} />);
    expect(bar().getByText('4 of 4 clauses read')).toBeInTheDocument();
    expect(bar().getByText('2 questions left')).toBeInTheDocument();
    const confirm = bar().getByRole('button', { name: 'Confirm this reading' });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAccessibleDescription('Answer the 2 questions first.');
  });

  it('names each chip by its clause and mark', () => {
    render(<PrepareScreen {...props()} />);
    expect(bar().getByRole('button', { name: 'Clause 1: Turned into a rule' })).toBeInTheDocument();
    expect(bar().getByRole('button', { name: 'Clause 2: No rule needed' })).toBeInTheDocument();
    expect(bar().getByRole('button', { name: 'Clause 3: Needs your answer' })).toBeInTheDocument();
    expect(bar().getByRole('button', { name: 'Clause 4: Needs your answer' })).toBeInTheDocument();
  });

  it('lets Confirm run once every question has an answer', async () => {
    const onConfirm = vi.fn();
    const answered = OPEN.map((question): Question => ({ ...question, answer: { kind: 'not_sure' } }));
    render(<PrepareScreen {...props({ version: version({ model: model(answered) }), onConfirm })} />);
    expect(bar().getByText('0 questions left')).toBeInTheDocument();
    expect(bar().getByRole('button', { name: 'Clause 3: Turned into a rule' })).toBeInTheDocument();
    await userEvent.click(bar().getByRole('button', { name: 'Confirm this reading' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('offers "Yes, that\'s right" only on a question with a proposed reading', async () => {
    const onAnswer = vi.fn();
    render(<PrepareScreen {...props({ onAnswer })} />);
    const yes = screen.getAllByRole('button', { name: "Yes, that's right" });
    expect(yes).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Clarify' })).toHaveLength(2);
    await userEvent.click(yes[0]!);
    expect(onAnswer).toHaveBeenCalledWith('Q3', { kind: 'confirm' });
  });

  it('tags each rule with where it came from, the document or the officer\'s answer, once confirmed', () => {
    const answered = OPEN.map((question): Question => ({ ...question, answer: { kind: 'confirm' } }));
    const confirmed = version({ model: model(answered), confirmedAt: '2026-12-06T02:00:00.000Z' });
    render(<PrepareScreen {...props({ version: confirmed })} />);
    expect(within(screen.getByRole('article', { name: 'Clause 1' })).getByText('From the document')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Clause 4' })).getByText('From your answer')).toBeInTheDocument();
  });

  it('takes the officer to a clause from its chip, even when the filter hides it', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen {...props()} />);
    await user.click(screen.getByRole('button', { name: 'Questions (2)' }));
    expect(screen.queryByRole('article', { name: 'Clause 1' })).not.toBeInTheDocument();
    await user.click(bar().getByRole('button', { name: 'Clause 1: Turned into a rule' }));
    expect(screen.getByRole('article', { name: 'Clause 1' })).toHaveFocus();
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
    expect(bar().getByRole('status')).toHaveTextContent('Read 1 of 13 clauses');
    expect(screen.getAllByText('Read 1 of 13 clauses')).toHaveLength(1);
    expect(bar().getByRole('button', { name: 'Confirm this reading' })).toHaveAccessibleDescription('Wait for the reading to finish.');
    expect(screen.getByRole('heading', { name: 'Reading your policy document' })).toBeInTheDocument();
    expect(screen.getByText('1 / 13 clauses analysed')).toBeInTheDocument();
    expect(screen.getByText('8%')).toBeInTheDocument();
  });

  it('shows an inline StageLoader above the workspace while reading a replacement policy', () => {
    render(
      <PrepareScreen
        {...props({
          pdfName: 'skas-v2.pdf',
          job: { state: 'running', line: 'Read 4 of 8 clauses', counts: { read: 4, total: 8, again: false } },
        })}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Reading replacement policy' })).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Clauses as understood' })).toBeInTheDocument();
  });

  it('shows a refused scan with "Choose another file", which takes a new PDF', async () => {
    const onFile = vi.fn();
    const { container } = render(<PrepareScreen {...props({ version: null, uploadError: SCANNED, onFile })} />);
    expect(screen.getByText(SCANNED)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose another file' })).toBeInTheDocument();
    expect(screen.getByText('Reading the PDF uses AI · adds to Spent so far (USD).')).toBeInTheDocument();
    const pdf = new File(['%PDF-1.7'], 'policy.pdf', { type: 'application/pdf' });
    await userEvent.upload(container.querySelector<HTMLInputElement>('input[type="file"]')!, pdf);
    expect(onFile).toHaveBeenCalledWith(pdf);
  });

  it('says why a reading stopped, with Try again', async () => {
    const onRetry = vi.fn();
    const failed = { type: 'failed' as const, kind: 'ai_failed', message: 'The AI service is busy.' };
    render(<PrepareScreen {...props({ version: null, job: { state: 'failed', failed }, onRetry })} />);
    expect(bar().getByText('The reading stopped: The AI service is busy.')).toBeInTheDocument();
    expect(screen.getByText('Nothing has been read yet.')).toBeInTheDocument();
    await userEvent.click(bar().getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('says where to start when no policy document has been uploaded', () => {
    render(<PrepareScreen {...props({ version: null })} />);
    expect(screen.getByText('Start from Home by dropping a policy document.')).toBeInTheDocument();
    expect(bar().getByRole('button', { name: 'Confirm this reading' })).toHaveAccessibleDescription('Upload a policy document first.');
  });

  it('shows the confirmation record and the way on once the reading is confirmed', async () => {
    const onNext = vi.fn();
    const confirmed = version({ confirmedAt: '2026-12-06T02:00:00.000Z' });
    render(<PrepareScreen {...props({ version: confirmed, confirmedWhat: 'Confirmed the reading of version 1', onNext })} />);
    expect(bar().getByText(/Confirmed the reading of version 1/)).toBeInTheDocument();
    expect(bar().queryByRole('button', { name: 'Confirm this reading' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Replace the policy file' })).not.toBeInTheDocument();
    await userEvent.click(bar().getByRole('button', { name: 'Go to Population' }));
    expect(onNext).toHaveBeenCalledOnce();
  });

  it('asks before replacing the policy file, because the reading and answers are cleared', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen {...props()} />);
    await user.click(screen.getByRole('button', { name: 'Replace the policy file' }));
    const ask = screen.getByRole('group', { name: 'Replace the policy document?' });
    expect(within(ask).getByText(
      'The reading, your answers and every later step of this policy check are cleared. Reading the PDF uses AI · adds to Spent so far (USD).',
    )).toBeInTheDocument();
    await user.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Replace the policy file' })).toHaveFocus();
  });

  it('asks before leaving with an unsaved answer', async () => {
    const onLeave = vi.fn();
    const onStay = vi.fn();
    render(<PrepareScreen {...props({ leave: { clauseIds: ['4'], onLeave, onStay } })} />);
    const ask = screen.getByRole('group', { name: 'Leave without saving?' });
    expect(within(ask).getByText("Your answer for clause 4 isn't saved.")).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole('button', { name: 'Leave without saving' }));
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it('holds Confirm while Clarify words are typed but not saved, naming the clause', () => {
    const answered = OPEN.map((question): Question => ({ ...question, answer: { kind: 'confirm' } }));
    render(<PrepareScreen {...props({ version: version({ model: model(answered) }), unsavedClauses: ['4'] })} />);
    expect(bar().getByRole('button', { name: 'Confirm this reading' })).toHaveAccessibleDescription('Save or clear your answer for clause 4 first.');
  });

  it('says Confirm uses AI when an answer is Clarify or Not sure, and not otherwise', () => {
    const withNotSure = OPEN.map((question): Question => ({ ...question, answer: { kind: 'not_sure' } }));
    const { unmount } = render(<PrepareScreen {...props({ version: version({ model: model(withNotSure) }) })} />);
    const note = 'Confirming uses AI · adds to Spent so far (USD).';
    expect(bar().getByRole('button', { name: 'Confirm this reading' })).toHaveAccessibleDescription(note);
    unmount();
    const confirmOnly = OPEN.map((question): Question => ({ ...question, answer: { kind: 'confirm' } }));
    render(<PrepareScreen {...props({ version: version({ model: model(confirmOnly) }) })} />);
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it('holds Confirm and the answers while a timed-out Confirm is checked', () => {
    const answered = OPEN.map((question): Question => ({ ...question, answer: { kind: 'not_sure' } }));
    render(<PrepareScreen {...props({ version: version({ model: model(answered) }), confirming: true, stillConfirming: true })} />);
    expect(bar().getByRole('button', { name: 'Confirm this reading' })).toHaveAccessibleDescription('Still confirming the reading…');
    for (const notSure of screen.getAllByRole('button', { name: 'Not sure' })) expect(notSure).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows what was understood of a clause beside its open question', () => {
    render(<PrepareScreen {...props()} />);
    const clause = screen.getByRole('article', { name: 'Clause 3' });
    expect(within(clause).getByText('The deadline date is unclear.')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: OPEN[0]!.text })).toBeInTheDocument();
    expect(screen.queryAllByText(/^Your answer:/)).toHaveLength(0);
  });

  it("refuses an unsupported file from its own picker with Home's line, and accepts .docx, .txt, and .md", async () => {
    const onFile = vi.fn();
    const { container } = render(<PrepareScreen {...props({ version: null, uploadError: SCANNED, onFile })} />);
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const image = new File(['png'], 'scan.png', { type: 'image/png' });
    await userEvent.upload(input, image, { applyAccept: false });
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

  it('says calmly when there are no questions to show, and lets the keyboard scroll the clauses', async () => {
    render(<PrepareScreen {...props({ version: version({ model: model([]) }) })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Questions (0)' }));
    expect(screen.getByText('The reader asked no questions.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Clauses as understood' })).toHaveAttribute('tabindex', '0');
  });

  it('offers Try again on a failed reading only when there is a file to send again, or nothing read to replace', () => {
    const failed = { type: 'failed' as const, kind: 'connection_lost', message: 'The live link to the reading broke.' };
    const { unmount } = render(<PrepareScreen {...props({ job: { state: 'failed', failed }, canRetry: false })} />);
    expect(bar().queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace the policy file' })).toBeInTheDocument();
    unmount();
    render(<PrepareScreen {...props({ version: null, job: { state: 'failed', failed }, canRetry: false })} />);
    expect(bar().getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('says beside every Try again that reading again uses AI, also when a reading is already on screen', () => {
    const usesAi = 'Reading the PDF uses AI · adds to Spent so far (USD).';
    const failed = { type: 'failed' as const, kind: 'connection_lost', message: 'The live link to the reading broke.' };
    const { unmount } = render(<PrepareScreen {...props({ job: { state: 'failed', failed } })} />);
    expect(screen.getByRole('region', { name: 'Clauses as understood' })).toBeInTheDocument();
    expect(bar().getByRole('button', { name: 'Try again' })).toHaveAccessibleDescription(usesAi);
    unmount();
    render(<PrepareScreen {...props({ version: null, job: { state: 'failed', failed }, canRetry: false })} />);
    expect(bar().getByRole('button', { name: 'Try again' })).toHaveAccessibleDescription(usesAi);
    expect(screen.getAllByText(usesAi)).toHaveLength(1);
  });
});
