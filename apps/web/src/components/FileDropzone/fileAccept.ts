// Checks a file against an input's accept list in code, because a dropped file never passes through the input's own
// filter. The list is the input's: comma-separated extensions (".pdf"), MIME types ("text/csv") or wildcards ("image/*").

/** Splits an accept string such as ".pdf, .csv" into its trimmed, lower-case parts. */
export function acceptParts(accept: string): string[] {
  return accept
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
}

/** Says whether a file matches any part of the accept list, by extension or MIME type; an empty list accepts all. */
export function isAccepted(file: File, accept: string): boolean {
  const parts = acceptParts(accept);
  if (parts.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return parts.some((part) => {
    if (part.startsWith('.')) return name.endsWith(part);
    if (part.endsWith('/*')) return type.startsWith(part.slice(0, -1));
    return type === part;
  });
}

/** Names each accepted type in a plain word for the officer, such as "PDF" for ".pdf" or "CSV" for "text/csv". */
export function acceptWords(accept: string): string[] {
  return [...new Set(acceptParts(accept).map(typeWord))];
}

/** Turns one accept part into a plain word: an extension or MIME subtype in capitals, or a wildcard's family. */
function typeWord(part: string): string {
  if (part.startsWith('.')) return part.slice(1).toUpperCase();
  const [family = '', subtype = ''] = part.split('/');
  if (subtype === '*') return family;
  if (family === 'text' && subtype === 'plain') return 'text';
  return subtype.replace(/^(x-|vnd\.)/, '').toUpperCase();
}
