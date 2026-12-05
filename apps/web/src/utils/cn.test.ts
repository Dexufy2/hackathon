import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('keeps a named text size beside a text colour', () => {
    expect(cn('text-meta text-ink')).toBe('text-meta text-ink');
    expect(cn('text-count', 'text-blocked')).toBe('text-count text-blocked');
  });

  it('keeps only the last of two text sizes, named or Tailwind', () => {
    expect(cn('text-meta', 'text-body')).toBe('text-body');
    expect(cn('text-body', 'text-sm')).toBe('text-sm');
  });

  it('merges the named radii, the overlay shadow and the shell sizes as it does Tailwind’s own', () => {
    expect(cn('rounded-tag', 'rounded-panel')).toBe('rounded-panel');
    expect(cn('shadow-overlay', 'shadow-none')).toBe('shadow-none');
    expect(cn('shadow-overlay shadow-ink')).toBe('shadow-overlay shadow-ink');
    expect(cn('p-gutter', 'p-4')).toBe('p-4');
    expect(cn('w-rail', 'w-12')).toBe('w-12');
    expect(cn('max-w-policy', 'max-w-none')).toBe('max-w-none');
  });

  it('joins conditional classes, objects and arrays', () => {
    expect(cn('px-4', false, null, { 'text-ink': true, 'text-blocked': false }, ['font-num'])).toBe('px-4 text-ink font-num');
  });
});
