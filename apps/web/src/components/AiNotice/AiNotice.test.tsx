import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aiNoticeWords } from '@constants/copy';
import { AiNotice } from './AiNotice';

describe('AiNotice', () => {
  it('renders the exact AI disclaimer without icons', () => {
    const { container } = render(<AiNotice className="mt-2" />);
    const notice = screen.getByText(
      'Answers are written by AI and may be wrong. Check the clause in the original policy.',
    );
    expect(notice).toBeInTheDocument();
    expect(notice.textContent).toBe(aiNoticeWords.notice);
    expect(notice).toHaveClass('text-meta', 'text-ink-muted', 'mt-2');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('says the rules engine decides, beside a citizen the AI simulated', () => {
    render(<AiNotice about="simulation" />);
    expect(screen.getByText(/written by AI and may be wrong\. The rules engine decides who is covered\./)).toBeInTheDocument();
  });
});
