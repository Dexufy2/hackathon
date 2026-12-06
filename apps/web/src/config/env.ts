// The only reader of import.meta.env in the web app. Services import config; nothing else does.

const LOCAL_API_URL = 'http://localhost:8787';

/** Reads the API base URL from VITE_API_URL, falling back to the local API, without a trailing slash. */
function readApiUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim();
  return (configured || (import.meta.env.PROD ? '' : LOCAL_API_URL)).replace(/\/+$/, '');
}

export const apiUrl = readApiUrl();
