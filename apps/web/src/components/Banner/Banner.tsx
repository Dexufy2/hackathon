import type { ReactNode } from 'react';
import { Info, OctagonAlert } from 'lucide-react';
import { cn } from '@utils/cn';
import { WarningDiamond } from './WarningDiamond';

// A full-width notice across a screen's panels, such as the Test screen's "Your AWS sign-in has expired…" or Retest's
// side-effect warning. Its sign shape carries the tone without colour: a warning diamond, a stop octagon, an info
// circle. Warning and blocked notices are alerts, so a screen reader announces them when they appear. Only the title
// line is the alert: the detail and buttons sit outside it, so pressing one never re-announces the notice.

const TONES = {
  warning: { Sign: WarningDiamond, box: 'border-side-effect/40 bg-side-effect-tint', ink: 'text-side-effect', role: 'alert' },
  blocked: { Sign: OctagonAlert, box: 'border-blocked/40 bg-blocked-tint', ink: 'text-blocked', role: 'alert' },
  info: { Sign: Info, box: 'border-signboard/30 bg-selected-soft', ink: 'text-signboard', role: undefined },
} as const;

export interface BannerProps {
  tone: 'warning' | 'blocked' | 'info';
  /** The one line that says what happened, such as "This change removes 1 household that could claim before." */
  title: string;
  /** More detail under the title, such as each affected citizen with their own buttons. */
  children?: ReactNode;
  /** Buttons at the end of the title line, such as Resume. */
  actions?: ReactNode;
  className?: string;
}

/** Shows a full-width notice: its sign, the title, any detail below, and actions at the end of the line. */
export function Banner({ tone, title, children, actions, className }: BannerProps) {
  const look = TONES[tone];
  return (
    <div data-tone={tone} className={cn('flex w-full items-start gap-3.5 rounded-panel border px-5 py-4', look.box, className)}>
      <look.Sign data-sign={tone} aria-hidden="true" className={cn('mt-px size-5 shrink-0', look.ink)} />
      <div className="min-w-0 flex-1">
        <p role={look.role} className={cn('text-body font-semibold', look.ink)}>
          {title}
        </p>
        {children && <div className="mt-1 text-body text-ink">{children}</div>}
      </div>
      {actions && <div className="flex flex-none flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
