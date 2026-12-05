import { describe, it, expect } from 'vitest';
import { ok, fail } from './result.js';

describe('Result helpers', () => {
  it('wraps data', () => expect(ok(3)).toEqual({ ok: true, data: 3 }));
  it('wraps an error with an optional kind', () =>
    expect(fail('Sign-in expired', 'auth_expired')).toEqual({ ok: false, error: 'Sign-in expired', kind: 'auth_expired' }));
});
