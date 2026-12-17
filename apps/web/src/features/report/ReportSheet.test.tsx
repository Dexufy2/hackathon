import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReportSheet } from './ReportSheet';

describe('ReportSheet', () => {
  it('says twice on the sheet, under the title and at its end, that an officer must check the AI-assisted draft', () => {
    render(<ReportSheet sections={[]} projectName="SKAS 2026" versionNumber={2} stale={false} />);
    const notices = screen.getAllByText(/These results are estimates for review, not decisions\./);
    expect(notices).toHaveLength(2);
    for (const notice of notices) {
      expect(notice).toHaveTextContent(
        'AI-assisted draft. These results are estimates for review, not decisions. An authorised officer must check them against the original policy and sign off before this report is used.',
      );
      expect(notice.closest('[data-report-sheet]')).not.toBeNull();
    }
    const sheet = screen.getByRole('article');
    expect(sheet.lastElementChild).toBe(notices[1]!.closest('p'));
    expect(screen.getByRole('heading', { level: 2 }).nextElementSibling?.nextElementSibling).toBe(notices[0]!.closest('p'));
  });
});
