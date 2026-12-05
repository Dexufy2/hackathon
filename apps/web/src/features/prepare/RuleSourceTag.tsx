import { Circle, Contrast } from 'lucide-react';
import type { PolicyRule } from '@civic/core';
import { prepareWords } from '@constants/copy';

// Where a rule came from, in FactTag's style but with Prepare's own words: a filled dot for "From the document", a
// half-filled dot for "From your answer". The words always show, so it reads without colour.

/** Shows a rule's source as its dot plus its words. */
export function RuleSourceTag({ source }: { source: PolicyRule['source'] }) {
  const fromDocument = source === 'document';
  const Dot = fromDocument ? Circle : Contrast;
  return (
    <span className="inline-flex items-center gap-1 text-caption font-normal whitespace-nowrap text-ink-muted">
      <Dot aria-hidden="true" className={fromDocument ? 'size-3 shrink-0 fill-current' : 'size-3 shrink-0 [&>path]:fill-current'} />
      {fromDocument ? prepareWords.fromDocument : prepareWords.fromAnswer}
    </span>
  );
}
