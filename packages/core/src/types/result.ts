/** The one result shape every service returns: data on success, a plain-English error and an optional kind on failure. */
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; kind?: string };

/** Wraps a value as a successful result, such as ok(3) → { ok: true, data: 3 }. */
export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

/** Wraps a plain-English error as a failed result; kind, such as 'auth_expired', is added only when given. */
export function fail(error: string, kind?: string): Result<never> {
  if (kind === undefined) return { ok: false, error };
  return { ok: false, error, kind };
}
