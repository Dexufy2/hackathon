import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Question } from '@civic/core';
import { QuestionCard } from './QuestionCard';

const question: Question = {
  id: 'q1',
  clauseId: '4',
  text: 'Does "eligible children" include children over 18 who are still studying?',
  proposedReading: 'Children under 18 only.',
};
const clause = { text: 'Each eligible child adds RM100 to the household’s payment.', page: 2 };

describe('QuestionCard', () => {
  it('calls onAnswer with the choice the officer makes', async () => {
    const onAnswer = vi.fn();
    const user = userEvent.setup();
    render(<QuestionCard question={question} clause={clause} onAnswer={onAnswer} />);
    await user.click(screen.getByRole('button', { name: "Yes, that's right" }));
    expect(onAnswer).toHaveBeenLastCalledWith({ kind: 'confirm' });
    await user.click(screen.getByRole('button', { name: 'Not sure' }));
    expect(onAnswer).toHaveBeenLastCalledWith({ kind: 'not_sure' });
  });

  it('opens a short field on Clarify and saves the officer’s own words', async () => {
    const onAnswer = vi.fn();
    const user = userEvent.setup();
    render(<QuestionCard question={question} onAnswer={onAnswer} />);
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    const field = screen.getByRole('textbox', { name: 'What does this clause mean?' });
    expect(field).toHaveFocus();
    const save = screen.getByRole('button', { name: 'Save answer' });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription('Write what this clause means first.');
    await user.type(field, '  Children under 21 in full-time study count.  ');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(onAnswer).toHaveBeenCalledWith({ kind: 'clarify', text: 'Children under 21 in full-time study count.' });
  });

  it('gives focus back to Clarify once the answer is saved, so it never falls to the page', async () => {
    const user = userEvent.setup();
    render(<QuestionCard question={question} onAnswer={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    await user.type(screen.getByRole('textbox', { name: 'What does this clause mean?' }), 'Under 21 in study.');
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clarify' })).toHaveFocus();
  });

  it('reports typed words while Clarify is open, and nothing once the field closes or the saved answer matches them', async () => {
    const onDraftChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<QuestionCard question={question} onAnswer={() => {}} onDraftChange={onDraftChange} />);
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    await user.type(screen.getByRole('textbox'), 'Under 21 in study.');
    expect(onDraftChange).toHaveBeenLastCalledWith('Under 21 in study.');
    // Saving closes the field, so the closed field no longer holds anything back.
    await user.click(screen.getByRole('button', { name: 'Save answer' }));
    expect(onDraftChange).toHaveBeenLastCalledWith('');
    // Once the saved answer matches, reopening Clarify still reports nothing unsaved.
    rerender(
      <QuestionCard question={question} answer={{ kind: 'clarify', text: 'Under 21 in study.' }} onAnswer={() => {}} onDraftChange={onDraftChange} />,
    );
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    expect(onDraftChange).toHaveBeenLastCalledWith('');
  });

  it('closes Clarify and reports nothing unsaved when another answer is picked, then restores the words on reopen', async () => {
    const onDraftChange = vi.fn();
    const onAnswer = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<QuestionCard question={question} onAnswer={onAnswer} onDraftChange={onDraftChange} />);
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    await user.type(screen.getByRole('textbox'), 'Under 21 in study.');
    expect(onDraftChange).toHaveBeenLastCalledWith('Under 21 in study.');

    await user.click(screen.getByRole('button', { name: 'Not sure' }));
    expect(onAnswer).toHaveBeenLastCalledWith({ kind: 'not_sure' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(onDraftChange).toHaveBeenLastCalledWith('');

    rerender(<QuestionCard question={question} answer={{ kind: 'not_sure' }} onAnswer={onAnswer} onDraftChange={onDraftChange} />);
    expect(onDraftChange).toHaveBeenLastCalledWith('');

    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    expect(screen.getByRole('textbox')).toHaveValue('Under 21 in study.');
    expect(onDraftChange).toHaveBeenLastCalledWith('Under 21 in study.');

    await user.click(screen.getByRole('button', { name: "Yes, that's right" }));
    expect(onAnswer).toHaveBeenLastCalledWith({ kind: 'confirm' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(onDraftChange).toHaveBeenLastCalledWith('');
    rerender(<QuestionCard question={question} answer={{ kind: 'confirm' }} onAnswer={onAnswer} onDraftChange={onDraftChange} />);
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    expect(screen.getByRole('textbox')).toHaveValue('Under 21 in study.');
    expect(onDraftChange).toHaveBeenLastCalledWith('Under 21 in study.');

    // Toggling Clarify closed clears the reported draft while keeping the words for reopen.
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(onDraftChange).toHaveBeenLastCalledWith('');
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    expect(screen.getByRole('textbox')).toHaveValue('Under 21 in study.');
    expect(onDraftChange).toHaveBeenLastCalledWith('Under 21 in study.');
  });

  it('takes up a new saved answer, but keeps the officer’s typing when the same answer arrives again', async () => {
    const user = userEvent.setup();
    const saved = (text: string) => ({ kind: 'clarify' as const, text });
    const { rerender } = render(<QuestionCard question={question} answer={saved('Under 21.')} onAnswer={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Clarify' }));
    const field = screen.getByRole('textbox');
    expect(field).toHaveValue('Under 21.');
    await user.type(field, ' In study');
    // A reload hands the screen a fresh answer object with the same words: the typing stays.
    rerender(<QuestionCard question={question} answer={saved('Under 21.')} onAnswer={() => {}} />);
    expect(screen.getByRole('textbox')).toHaveValue('Under 21. In study');
    // A different saved answer replaces the draft.
    rerender(<QuestionCard question={question} answer={saved('Under 21 in full-time study.')} onAnswer={() => {}} />);
    expect(screen.getByRole('textbox')).toHaveValue('Under 21 in full-time study.');
  });

  it('lays the clause and the question out on responsive columns, or the screen’s own when given', () => {
    const { rerender } = render(<QuestionCard question={question} clause={clause} onAnswer={() => {}} />);
    const article = screen.getByRole('article');
    const grid = article.firstElementChild;
    expect(grid).toHaveClass('grid', 'grid-cols-1', 'split:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]');
    expect(article.className).not.toMatch(/grid-cols/);
    rerender(<QuestionCard question={question} clause={clause} columns="grid-cols-1" onAnswer={() => {}} />);
    expect(screen.getByRole('article').firstElementChild).toHaveClass('grid-cols-1');
    expect(screen.getByRole('article').firstElementChild).not.toHaveClass('split:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]');
  });

  it('can take focus itself, so a screen can move the officer to the first question', () => {
    const ref = createRef<HTMLElement>();
    render(<QuestionCard ref={ref} question={question} onAnswer={() => {}} />);
    const article = screen.getByRole('article', { name: question.text });
    expect(ref.current).toBe(article);
    expect(article).toHaveAttribute('tabindex', '-1');
    ref.current?.focus();
    expect(article).toHaveFocus();
  });

  it('shows the clause as a quote, the question, and what the reader proposed', () => {
    render(<QuestionCard question={question} clause={clause} onAnswer={() => {}} />);
    expect(screen.getByText('Clause 4 · page 2')).toBeInTheDocument();
    expect(screen.getByText(clause.text)).toBeInTheDocument();
    expect(screen.getByRole('article', { name: question.text })).toBeInTheDocument();
    expect(screen.getByText('Children under 18 only.')).toBeInTheDocument();
  });

  it('offers no "Yes, that\'s right" when the reader proposed nothing', () => {
    render(<QuestionCard question={{ ...question, proposedReading: undefined }} onAnswer={() => {}} />);
    expect(screen.queryByRole('button', { name: "Yes, that's right" })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clarify' })).toBeInTheDocument();
  });

  it('marks the saved answer as pressed and says what it was', () => {
    const answered: Question = { ...question, answer: { kind: 'clarify', text: 'Under 21 in study.' } };
    render(<QuestionCard question={answered} onAnswer={() => {}} />);
    expect(screen.getByRole('button', { name: 'Clarify' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Not sure' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/Your answer/)).toHaveTextContent('Your answer: Under 21 in study.');
  });

  it('lets the answer prop stand in for the saved one', () => {
    render(<QuestionCard question={question} answer={{ kind: 'not_sure' }} onAnswer={() => {}} />);
    expect(screen.getByRole('button', { name: 'Not sure' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Your answer/)).toHaveTextContent('Your answer: Not sure');
  });
});
