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

  it('gives plain officer messages without developer instructions while keeping press Resume', () => {
    const auth = parseError({ name: 'ExpiredTokenException' }).message;
    expect(auth).toBe('The AI service connection expired. Wait a moment, then press Resume. If this continues, contact your Civic Zero administrator.');
    expect(auth).not.toMatch(/aws sso|profile|console/i);
    expect(auth).toContain('press Resume');

    const denied = parseError({ name: 'AccessDeniedException' }).message;
    expect(denied).toBe('The AI service is not available right now. Wait a moment, then press Resume, or contact your Civic Zero administrator.');
    expect(denied).not.toMatch(/aws|bedrock|console|model access/i);
    expect(denied).toContain('press Resume');

    expect(parseError({ name: 'TimeoutError' }).message).toContain('Press Resume');
    expect(parseError(new Error('boom')).message).not.toMatch(/press Resume/i);
  });

  it('logs only the error name, message and kind once, never the whole error object', () => {
    const cause = Object.assign(new Error('Rate exceeded'), { name: 'ThrottlingException', $response: { body: 'Officer: Aminah, 012-3456789' } });
    parseError(cause);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged.mock.calls[0]).toEqual(['[civic-zero] raw error:', { name: 'ThrottlingException', message: 'Rate exceeded', kind: 'throttled' }]);
    expect(JSON.stringify(logged.mock.calls[0])).not.toMatch(/Aminah|012-3456789|stack/);
  });

  it('logs a thrown string as the message, and an empty name and message for a value with neither', () => {
    parseError('just a string');
    parseError(null);
    expect(logged.mock.calls[0]?.[1]).toEqual({ name: '', message: 'just a string', kind: 'unknown' });
    expect(logged.mock.calls[1]?.[1]).toEqual({ name: '', message: '', kind: 'unknown' });
  });

  it('turns a thrown error into a failed result', () =>
    expect(failFromError({ name: 'ThrottlingException' })).toEqual({ ok: false, error: parseError({ name: 'ThrottlingException' }).message, kind: 'throttled' }));
});
