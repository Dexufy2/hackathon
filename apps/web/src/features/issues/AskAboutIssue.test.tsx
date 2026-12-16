import { render, screen } from '@testing-library/react';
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
});
