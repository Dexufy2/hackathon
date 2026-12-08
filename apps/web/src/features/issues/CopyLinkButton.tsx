import { useEffect, useState } from 'react';
import { Check, Link2 } from 'lucide-react';
import { Button } from '@components/ui/button';
import { issuesWords } from '@constants/copy';
import { cn } from '@utils/cn';

// The ghost "Copy link" button in an open issue's hero header: puts the issue's own address on the clipboard. The
// button's label turns to "Link copied" for a few seconds without changing width; a clipboard failure displays a
// clear fallback instruction spanning both columns below the header controls.

const SAID_FOR_MS = 4000;
const GHOST = 'self-start underline underline-offset-3 hover:bg-transparent';
const LABEL = 'col-start-1 row-start-1 inline-flex items-center gap-1.5';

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
          <span className={LABEL}>
            {copied ? <Check aria-hidden="true" className="size-3.5 shrink-0 text-can" /> : <Link2 aria-hidden="true" className="size-3.5 shrink-0" />}
            {copied ? issuesWords.linkCopied : issuesWords.copyLink}
          </span>
          <span aria-hidden="true" className={cn(LABEL, 'invisible')}>
            <Link2 aria-hidden="true" className="size-3.5 shrink-0" />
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
