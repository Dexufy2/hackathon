import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FactSource } from '@constants/copy';
import { FactTag } from './FactTag';

/** Gives the class of the dot drawn inside a tag, after checking it is hidden from screen readers. */
function dotShapeOf(tag: HTMLElement): string | null {
  const dot = tag.querySelector('svg');
  expect(dot).toHaveAttribute('aria-hidden', 'true');
  return dot?.getAttribute('class') ?? null;
}

describe('FactTag', () => {
  it.each<[FactSource, string]>([
    ['data', 'From data'],
    ['assumed', 'Assumed for this test'],
    ['unknown', 'Unknown'],
  ])('shows %s as a dot plus the words "%s"', (source, words) => {
    render(<FactTag source={source} />);
    dotShapeOf(screen.getByText(words));
  });

  it('keeps Unknown readable without colour: its own dashed, hollow dot and the word', () => {
    const sources: FactSource[] = ['data', 'assumed', 'unknown'];
    const shapes = sources.map((source) => {
      const { unmount } = render(<FactTag source={source} />);
      const shape = dotShapeOf(screen.getByText(/./));
      unmount();
      return shape;
    });
    expect(new Set(shapes).size).toBe(3);
    expect(shapes[2]).toMatch(/dashed/);
  });
});
