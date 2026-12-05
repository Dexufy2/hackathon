import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Outcome } from '@civic/core';
import { OutcomeTag } from './OutcomeTag';

/** Gives the drawn icon inside a tag, which must be hidden from screen readers. */
function iconIn(tag: HTMLElement): SVGElement {
  const icon = tag.querySelector('svg');
  if (!icon) throw new Error('The tag has no icon');
  return icon;
}

describe('OutcomeTag', () => {
  it.each<[Outcome, string]>([
    ['route_open', 'Can claim'],
    ['blocked', 'Blocked'],
    ['excluded', 'Not covered by this policy'],
    ['unknown', 'Unknown'],
  ])('shows %s as an icon plus the word "%s"', (outcome, word) => {
    render(<OutcomeTag outcome={outcome} />);
    const tag = screen.getByText(word);
    expect(iconIn(tag)).toHaveAttribute('aria-hidden', 'true');
  });

  it('gives each outcome its own shape, so none relies on colour', () => {
    const outcomes: Outcome[] = ['route_open', 'blocked', 'excluded', 'unknown'];
    const shapes = outcomes.map((outcome) => {
      const { unmount } = render(<OutcomeTag outcome={outcome} />);
      const shape = iconIn(screen.getByText(/./)).getAttribute('class');
      unmount();
      return shape;
    });
    expect(new Set(shapes).size).toBe(outcomes.length);
  });

  it('keeps Unknown readable without colour: a question-mark shape, a dashed edge and the word', () => {
    render(<OutcomeTag outcome="unknown" />);
    const tag = screen.getByText('Unknown');
    expect(iconIn(tag).getAttribute('class')).toMatch(/question/);
    expect(tag.className).toMatch(/border-dashed/);
  });
});
