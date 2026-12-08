import { fail, ok, type Result } from '@civic/core';

// Fetches a policy file the web bundle ships (a ready-to-use policy under /samples) and hands it back as a File, so it
// can be uploaded exactly as a file the officer chose. Never throws: a failed fetch is a failed Result.

const TIMEOUT_MS = 20_000;

/** Fetches a bundled file by its address and wraps it as a File with the given name and type. */
export async function fetchBundledFile(url: string, fileName: string, type: string): Promise<Result<File>> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return fail(`The file answered ${response.status}.`);
    const blob = await response.blob();
    if (blob.size === 0) return fail('The file was empty.');
    return ok(new File([blob], fileName, { type }));
  } catch {
    return fail('The file could not be fetched.');
  }
}
