import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { JourneyStep, Outcome } from '@civic/core';
import { JourneyStepItem } from './JourneyStepItem';

/** Draws one step on its own route line, as the ending step when `endedWith` is given. */
function renderStep(result: JourneyStep['result'], endedWith?: Outcome): HTMLElement {
  const step: JourneyStep = { label: 'Acknowledge the claim', clauseId: '10', result, detail: 'Checked' };
  render(
    <ol>
      <JourneyStepItem step={step} endedWith={endedWith} />
      <JourneyStepItem step={{ ...step, label: 'Next step' }} />
    </ol>,
  );
  const [first] = screen.getAllByRole('listitem');
  if (!first) throw new Error('No step was drawn');
  return first;
}

describe('JourneyStepItem', () => {
  it('leaves a solid green line after a step that passed', () => {
    const item = renderStep('pass');
    expect(item).toHaveClass('before:border-can');
    expect(item).not.toHaveClass('before:border-dashed');
  });

  it.each<[string, JourneyStep['result'], Outcome | undefined, string]>([
    ['an unknown step', 'unknown', undefined, 'before:border-unknown'],
    ['a step that does not apply', 'fail', undefined, 'before:border-control'],
    ['a step that only informs', 'info', undefined, 'before:border-control'],
    ['the step where the journey was blocked', 'fail', 'blocked', 'before:border-blocked'],
  ])('leaves a dashed line in its own colour after %s, never green', (_name, result, endedWith, colour) => {
    const item = renderStep(result, endedWith);
    expect(item).toHaveClass('before:border-dashed', colour);
    expect(item).not.toHaveClass('before:border-can');
  });

  it('draws the solid tick sign on a passed step', () => {
    const passed = renderStep('pass');
    expect(passed.querySelector('svg circle[fill="currentColor"]')).not.toBeNull();
  });

  it('draws the dashed Unclear sign on an unknown step, hidden from screen readers', () => {
    const unsure = renderStep('unknown');
    const sign = unsure.querySelector('svg');
    expect(sign).toHaveAttribute('aria-hidden', 'true');
    expect(sign?.querySelector('circle[stroke-dasharray]')).not.toBeNull();
    expect(unsure).toHaveTextContent('Unclear');
  });
});
