import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApprovalLine } from './ApprovalLine';

// Built from local time, so the expected words hold in any time zone the tests run in.
const AT = new Date(2026, 11, 6, 14, 2).toISOString();

describe('ApprovalLine', () => {
  it('says what was decided, by whom and when', () => {
    render(<ApprovalLine what="Approved" by="Nur Aisyah binti Rahman" at={AT} />);
    const line = screen.getByText(/Approved/);
    expect(line).toHaveTextContent('Approved by Nur Aisyah binti Rahman, 6 Dec 2026, 14:02');
    expect(line.querySelector('time')).toHaveAttribute('dateTime', AT);
  });

  it('leaves out who and when if they are not known', () => {
    render(<ApprovalLine what="Confirmed the reading of version 1" />);
    expect(screen.getByText('Confirmed the reading of version 1')).toBeInTheDocument();
    expect(document.querySelector('time')).toBeNull();
  });

  it('leaves the time out, without failing, when the time it was given is not a real time', () => {
    render(<ApprovalLine what="Approved" by="Nur Aisyah binti Rahman" at="last Tuesday" />);
    expect(screen.getByText(/Approved/)).toHaveTextContent(/^Approved by Nur Aisyah binti Rahman$/);
    expect(document.querySelector('time')).toBeNull();
  });

  it('gives the time without a name', () => {
    render(<ApprovalLine what="Approved" at={AT} />);
    expect(screen.getByText(/Approved/)).toHaveTextContent('Approved, 6 Dec 2026, 14:02');
  });
});
