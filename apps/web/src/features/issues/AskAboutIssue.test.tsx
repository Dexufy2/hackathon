import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { aiNoticeWords } from '@constants/copy';
import { AskAboutIssue } from './AskAboutIssue';

describe('AskAboutIssue', () => {
  it('shows the AI notice once directly under the question box', () => {
    render(<AskAboutIssue draft="" onDraftChange={vi.fn()} onAsk={vi.fn()} asking={false} />);
    const field = screen.getByRole('textbox', { name: 'Your question' });
    const notices = screen.getAllByText(aiNoticeWords.notice);
    expect(notices).toHaveLength(1);
    expect(field.compareDocumentPosition(notices[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('refuses a question over 500 characters with the reason, keeps its words and sends nothing', async () => {
    const onAsk = vi.fn();
    const { rerender } = render(<AskAboutIssue draft={'a'.repeat(501)} onDraftChange={vi.fn()} onAsk={onAsk} asking={false} />);
    const field = screen.getByRole('textbox', { name: 'Your question' });
    expect(field).toHaveValue('a'.repeat(501));
    expect(field).not.toHaveAttribute('maxlength');
    expect(field).toBeInvalid();
    expect(screen.getByText('This question is too long: 501 characters. Shorten it to 500 or fewer.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(onAsk).not.toHaveBeenCalled();
    rerender(<AskAboutIssue draft={'a'.repeat(500)} onDraftChange={vi.fn()} onAsk={onAsk} asking={false} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(onAsk).toHaveBeenCalledTimes(1);
  });
});
