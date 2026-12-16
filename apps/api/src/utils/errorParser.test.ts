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

  it('gives plain officer messages that fit every screen, without developer instructions or a button name', () => {
    const auth = parseError({ name: 'ExpiredTokenException' }).message;
    expect(auth).toBe('The AI service connection expired. Wait a moment, then try again. If this continues, contact your Civic Zero administrator.');
    expect(auth).not.toMatch(/aws sso|profile|console/i);
    expect(auth).toContain('try again');

    const denied = parseError({ name: 'AccessDeniedException' }).message;
    expect(denied).toBe('The AI service is not available right now. Wait a moment, then try again, or contact your Civic Zero administrator.');
    expect(denied).not.toMatch(/aws|bedrock|console|model access/i);
    expect(denied).toContain('try again');

    expect(parseError({ name: 'TimeoutError' }).message).toContain('try again');
    // Only the test run screen has a Resume button, so no message names it.
    for (const name of ['ExpiredTokenException', 'AccessDeniedException', 'ThrottlingException', 'TimeoutError']) {
      expect(parseError({ name }).message).not.toMatch(/resume/i);
    }
    expect(parseError(new Error('boom')).message).not.toMatch(/press Resume/i);
  });

  it('logs the raw error once', () => {
    const cause = new Error('boom');
    parseError(cause);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toContain(cause);
  });

  it('turns a thrown error into a failed result', () =>
    expect(failFromError({ name: 'ThrottlingException' })).toEqual({ ok: false, error: parseError({ name: 'ThrottlingException' }).message, kind: 'throttled' }));
});
