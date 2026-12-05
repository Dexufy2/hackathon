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
