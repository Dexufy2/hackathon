import { fail, type Result } from '@civic/core';

// Turns any thrown error into a plain-English message and a kind the app can act on.

export type ErrorKind =
  | 'auth_expired'
  | 'throttled'
  | 'model_denied'
  | 'timeout'
  | 'invalid_output'
  | 'max_tokens'
  | 'budget'
  | 'unknown';
export interface ParsedError { message: string; kind: ErrorKind }

// invalid_output, max_tokens and budget are never thrown: bedrockService raises invalid_output when an AI answer is
// malformed, max_tokens when it is cut off at the token limit, and budget when AI spend has reached the cap.
type ThrownKind = Exclude<ErrorKind, 'invalid_output' | 'max_tokens' | 'budget'>;

// Error names from Bedrock and from the SDK's SSO credential and token providers.
const KIND_BY_NAME = new Map<string, ThrownKind>([
  ['ExpiredTokenException', 'auth_expired'],
  ['UnrecognizedClientException', 'auth_expired'],
  ['CredentialsProviderError', 'auth_expired'],
  ['TokenProviderError', 'auth_expired'],
  ['ThrottlingException', 'throttled'],
  ['ServiceQuotaExceededException', 'throttled'],
  ['ServiceUnavailableException', 'throttled'],
  ['ModelNotReadyException', 'throttled'],
  ['InternalServerException', 'throttled'],
  ['AccessDeniedException', 'model_denied'],
  ['ResourceNotFoundException', 'model_denied'],
  ['TimeoutError', 'timeout'],
  ['ModelTimeoutException', 'timeout'],
]);

const MESSAGES: Record<ThrownKind, string> = {
  auth_expired: 'The AI service connection expired. Wait a moment, then press Resume. If this continues, contact your Civic Zero administrator.',
  throttled: 'Amazon Bedrock is busy right now. Wait a minute, then press Resume.',
  model_denied: 'The AI service is not available right now. Wait a moment, then press Resume, or contact your Civic Zero administrator.',
  timeout: 'The AI took too long to answer. Press Resume to try again.',
  unknown: 'Something went wrong. Please try again.',
};

/** Reads the name of a thrown value, or an empty string when it has none. */
function readErrorName(cause: unknown): string {
  if (typeof cause !== 'object' || cause === null) return '';
  const name = (cause as { name?: unknown }).name;
  return typeof name === 'string' ? name : '';
}

/** Logs the raw error once and returns a plain message with its kind. */
export function parseError(cause: unknown): ParsedError {
  console.error('[civic-zero] raw error:', cause);
  const kind = KIND_BY_NAME.get(readErrorName(cause)) ?? 'unknown';
  return { message: MESSAGES[kind], kind };
}

/** Turns a thrown error into a failed Result through parseError. */
export function failFromError(cause: unknown): Result<never> {
  const { message, kind } = parseError(cause);
  return fail(message, kind);
}
