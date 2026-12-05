import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { failFromError, parseError } from './errorParser.js';

describe('parseError', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { logged = vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { logged.mockRestore(); });

  it.each([
    [{ name: 'ExpiredTokenException' }, 'auth_expired'], [{ name: 'UnrecognizedClientException' }, 'auth_expired'],
    [{ name: 'CredentialsProviderError' }, 'auth_expired'], [{ name: 'TokenProviderError' }, 'auth_expired'],
    [{ name: 'ThrottlingException' }, 'throttled'], [{ name: 'AccessDeniedException' }, 'model_denied'],
    [{ name: 'TimeoutError' }, 'timeout'], [new Error('boom'), 'unknown'], ['just a string', 'unknown'], [null, 'unknown'],
  ])('classifies %o', (err, kind) => expect(parseError(err).kind).toBe(kind));

  it('tells the officer how to sign in again', () =>
    expect(parseError({ name: 'ExpiredTokenException' }).message).toBe('Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.'));

  it('logs the raw error once', () => {
    const cause = new Error('boom');
    parseError(cause);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toContain(cause);
  });

  it('turns a thrown error into a failed result', () =>
    expect(failFromError({ name: 'ThrottlingException' })).toEqual({ ok: false, error: parseError({ name: 'ThrottlingException' }).message, kind: 'throttled' }));
});
