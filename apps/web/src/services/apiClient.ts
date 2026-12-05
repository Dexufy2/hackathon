import { fail, ok, type Result } from '@civic/core';
import { apiUrl } from '@config/env';
import { apiErrorWords } from '@constants/copy';

// The one door to the Civic Zero API. Every call has a 20 s timeout and never throws: success is ok(data), and
// any failure is fail(message) in plain English. The server's own { error } message is passed on word for word.

const TIMEOUT_MS = 20_000;

type ParsedBody = { readable: true; value: unknown } | { readable: false };

/** Gets JSON from an API path such as '/api/spend'. */
export function apiGet<T>(path: string): Promise<Result<T>> {
  return request<T>(path, { method: 'GET' });
}

/** Sends a JSON body, or FormData as a multipart upload, to an API path and reads the JSON answer. */
export function apiSend<T>(method: 'POST' | 'PUT' | 'PATCH', path: string, body?: unknown | FormData): Promise<Result<T>> {
  const encoded = encodeBody(body);
  if (!encoded.ok) return Promise.resolve(encoded);
  return request<T>(path, { method, ...encoded.data });
}

/** Builds the body and headers: FormData goes as it is, so the browser sets the multipart boundary; anything else is
 * JSON. A body JSON can't hold, such as a loop or a BigInt, is a failed Result, never a throw. */
function encodeBody(body: unknown): Result<RequestInit> {
  if (body === undefined) return ok({});
  if (body instanceof FormData) return ok({ body });
  try {
    return ok({ body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  } catch {
    return fail(apiErrorWords.unsendable, 'unsendable');
  }
}

/** Runs one fetch, reading the body inside the timeout, and turns the answer or the failure into a Result. */
async function request<T>(path: string, init: RequestInit): Promise<Result<T>> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  try {
    const response = await fetch(`${apiUrl}${path}`, { ...init, signal: controller.signal });
    return await readResponse<T>(response);
  } catch {
    return timedOut ? fail(apiErrorWords.timeout, 'timeout') : fail(apiErrorWords.network, 'network');
  } finally {
    clearTimeout(timer);
  }
}

/** Turns a response into a Result: its JSON on success, the server's { error } or a plain message on failure. */
async function readResponse<T>(response: Response): Promise<Result<T>> {
  const body = await parseBody(response);
  if (response.ok) return body.readable ? ok(body.value as T) : fail(apiErrorWords.badResponse, 'bad_response');
  const message = body.readable ? errorMessageOf(body.value) : undefined;
  return message === undefined ? fail(apiErrorWords.serverError, 'server_error') : fail(message);
}

/** Reads a response body as JSON; a body that isn't JSON, such as a plain-text refusal, comes back as unreadable. */
async function parseBody(response: Response): Promise<ParsedBody> {
  const text = await response.text();
  try {
    return { readable: true, value: JSON.parse(text) };
  } catch {
    return { readable: false };
  }
}

/** Picks the server's error message out of an { error } body, if it has a non-empty one. */
function errorMessageOf(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('error' in value)) return undefined;
  const { error } = value;
  return typeof error === 'string' && error.trim() !== '' ? error : undefined;
}
