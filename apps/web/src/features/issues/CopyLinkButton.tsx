import { useEffect, useState } from 'react';
import { Button } from '@components/ui/button';
import { issuesWords } from '@constants/copy';
import { cn } from '@utils/cn';

// The ghost "Copy link" button in an open issue's header: it puts the issue's own address on the clipboard. It draws
// as two cells of the header's two-column grid, so nothing it says ever narrows the title. The button's label turns to
// "Link copied" for a few seconds, and both labels share one cell, so its width never changes. The status line below
// spans the header: it reads the confirmation out to screen readers, and when the browser refuses, it shows how to copy
// the link by hand until the next try.

const SAID_FOR_MS = 4000;
/** ActionWithReason's ghost look: an underlined word with no fill. */
const GHOST = 'self-start underline underline-offset-3 hover:bg-transparent';
const LABEL = 'col-start-1 row-start-1';

type Said = 'copied' | 'failed' | null;

/** Copies an issue's link, confirming it in the button's label, or saying below how to copy it by hand. */
export function CopyLinkButton({ link }: { link: string }) {
  const [said, setSaid] = useState<Said>(null);
  useEffect(() => {
    if (said !== 'copied') return;
    const timer = setTimeout(() => setSaid(null), SAID_FOR_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setSaid('copied');
    } catch {
      setSaid('failed');
    }
  };

  const copied = said === 'copied';
  return (
    <>
      <Button type="button" variant="ghost" size="sm" className={GHOST} onClick={() => void copy()}>
        <span className="grid justify-items-end">
          <span className={LABEL}>{copied ? issuesWords.linkCopied : issuesWords.copyLink}</span>
          <span aria-hidden="true" className={cn(LABEL, 'invisible')}>
            {copied ? issuesWords.copyLink : issuesWords.linkCopied}
          </span>
        </span>
      </Button>
      <p role="status" className={said === 'failed' ? 'col-span-2 mt-1 text-meta text-ink-muted' : 'sr-only'}>
        {said === 'failed' ? issuesWords.copyFailed : copied ? issuesWords.linkCopied : ''}
      </p>
    </>
  );
}
