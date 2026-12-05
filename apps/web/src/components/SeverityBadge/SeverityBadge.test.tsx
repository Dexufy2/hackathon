import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Severity } from '@civic/core';
import { SeverityBadge } from './SeverityBadge';

describe('SeverityBadge', () => {
  it.each<[Severity, string, number]>([
    ['critical', 'Critical', 3],
    ['medium', 'Medium', 2],
    ['low', 'Low', 1],
  ])('shows %s as the word "%s" and a meter with %i of 3 bars filled', (severity, word, filled) => {
    render(<SeverityBadge severity={severity} />);
    const badge = screen.getByText(word);
    const meter = badge.querySelector('svg');
    expect(meter).toHaveAttribute('aria-hidden', 'true');
    expect(meter?.querySelectorAll('[data-filled="true"]')).toHaveLength(filled);
    expect(meter?.querySelectorAll('rect')).toHaveLength(3);
  });
});
