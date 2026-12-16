import { aiNoticeWords } from '@constants/copy';
import { cn } from '@utils/cn';

// Quiet, reusable reminder shown alongside AI-written wording. Uses existing Signboard meta typography and muted ink
// only: no new colours, no icons, and natural text wrapping so it stays readable down to 375 px viewports.

interface AiNoticeProps {
  className?: string;
}

/** Displays the standard AI disclaimer in plain muted copy matching existing screen meta text. */
export function AiNotice({ className }: AiNoticeProps) {
  return <p className={cn('text-meta text-ink-muted', className)}>{aiNoticeWords.notice}</p>;
}
