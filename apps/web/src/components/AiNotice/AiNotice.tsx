import { aiNoticeWords } from '@constants/copy';
import { cn } from '@utils/cn';

// Quiet, reusable reminder shown alongside AI-written wording. Uses existing Signboard meta typography and muted ink
// only: no new colours, no icons, and natural text wrapping so it stays readable down to 375 px viewports.

interface AiNoticeProps {
  /** Which wording to show: AI answers about the policy, or a citizen the AI simulated. */
  about?: keyof typeof aiNoticeWords;
  className?: string;
}

/** Displays the standard AI disclaimer in plain muted copy matching existing screen meta text. */
export function AiNotice({ about = 'notice', className }: AiNoticeProps) {
  return <p className={cn('text-meta text-ink-muted', className)}>{aiNoticeWords[about]}</p>;
}
