import type { ReactNode } from 'react';

// A calm empty or waiting state inside a panel: one title line, an optional line saying what to do, and an optional
// action. It sits flat in the panel body, never as a card inside the panel.

interface EmptyStateProps {
  title: string;
  body?: string;
  /** A button or link that moves the officer on, such as "Choose another file". */
  action?: ReactNode;
  className?: string;
}

/** Shows a panel's empty state: the title, then the body line and the action when given. */
export function EmptyState({ title, body, action, className }: EmptyStateProps) {
  return (
    <div className={['flex flex-col items-start px-5 py-8', className].filter(Boolean).join(' ')}>
      <p className="text-title text-ink">{title}</p>
      {body && <p className="mt-1.5 max-w-[60ch] text-body text-ink-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
