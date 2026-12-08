import { describe, expect, it } from 'vitest';
import { readingText } from './readingText';

describe('readingText', () => {
  it('drops a label the AI put at the start, so the screen label is not doubled', () => {
    expect(readingText('We read this as: proxy completion is allowed.')).toBe('Proxy completion is allowed.');
    expect(readingText('I read it as: Only a counter.')).toBe('Only a counter.');
    expect(readingText('Proposed reading: By 15 December 2026.')).toBe('By 15 December 2026.');
  });

  it('leaves a plain reading as it is', () => {
    expect(readingText('Children under 18 only.')).toBe('Children under 18 only.');
    expect(readingText('We read the deadline strictly.')).toBe('We read the deadline strictly.');
  });
});
