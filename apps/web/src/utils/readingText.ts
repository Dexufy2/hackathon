// How the AI's proposed reading of a clause reads on screen. The screen already labels it ("I read it as: …"), but the
// AI sometimes starts the sentence with its own label, such as "We read this as: …", which would double the label.
// The stored text is never changed.

const OWN_LABEL = /^\s*(?:(?:we|i)\s+(?:read|interpret)\s+(?:this|it|the clause)\s+as|proposed reading|our reading)\s*:\s*/i;

/** Gives a proposed reading without a label of its own at the start, with its first letter capitalised. */
export function readingText(text: string): string {
  const plain = text.replace(OWN_LABEL, '').trim();
  return plain ? plain.charAt(0).toUpperCase() + plain.slice(1) : text;
}
