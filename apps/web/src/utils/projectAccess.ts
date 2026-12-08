function key(account: string | undefined, id: string) {
  return JSON.stringify(['civic-zero', 'last-opened', account ?? null, id]);
}

export function lastProjectAccess(account: string | undefined, id: string): string | undefined {
  try {
    return localStorage.getItem(key(account, id)) ?? undefined;
  } catch {
    return undefined;
  }
}

export function recordProjectAccess(account: string | undefined, id: string) {
  try {
    localStorage.setItem(key(account, id), new Date().toISOString());
  } catch {
    // The project remains usable when browser storage is unavailable.
  }
}
