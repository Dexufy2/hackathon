import { useEffect, useState } from 'react';
import { ActionWithReason } from '@components/ActionWithReason/ActionWithReason';
import { issuesWords } from '@constants/copy';

// The ghost "Copy link" button in an open issue's header: it puts the issue's own address on the clipboard and says
// "Link copied" for a few seconds, or how to copy it by hand when the browser refuses.

const SAID_FOR_MS = 4000;

/** Copies an issue's link and confirms it with a short line beside the button. */
export function CopyLinkButton({ link }: { link: string }) {
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(''), SAID_FOR_MS);
    return () => clearTimeout(timer);
  }, [said]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setSaid(issuesWords.linkCopied);
    } catch {
      setSaid(issuesWords.copyFailed);
    }
  };

  return (
    <span className="flex flex-none items-center gap-2">
      <span role="status" className="max-w-56 text-right text-meta text-ink-muted">
        {said}
      </span>
      <ActionWithReason label={issuesWords.copyLink} variant="ghost" size="sm" onClick={() => void copy()} />
    </span>
  );
}
