// Reads whole numbers from URL path parameters strictly: digits only, so "2abc", "1.5", "1e3", "-1" and " 2" are refused.

const DIGITS = /^\d+$/;

/** Reads a path parameter as a whole number of 0 or more, such as a list index; undefined when it is not one. */
export function parseNonNegativeInt(raw: string): number | undefined {
  if (!DIGITS.test(raw)) return undefined;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : undefined;
}

/** Reads a path parameter as a whole number of 1 or more, such as a version number; undefined when it is not one. */
export function parsePositiveInt(raw: string): number | undefined {
  const value = parseNonNegativeInt(raw);
  return value !== undefined && value >= 1 ? value : undefined;
}
