import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@utils/cn';

// A card that sits above the town and takes the officer's attention: choosing a citizen, the ending, the pause menu.
// It floats, so it carries the overlay shadow over an Ink scrim; its header and action bar stay pinned and only the
// body scrolls. Focus moves to the element marked data-autofocus (or the card) when it opens.

interface GameCardProps {
  labelledBy: string;
  header: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  /** Card width: md for the pause menu, lg for choosing and the ending. */
  size?: 'md' | 'lg';
  className?: string;
}

/** Draws a centred card over the town with a pinned header, a scrolling body and a pinned action bar. */
export function GameCard({ labelledBy, header, children, actions, size = 'lg', className }: GameCardProps) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const target = card.current?.querySelector<HTMLElement>('[data-autofocus]') ?? card.current;
    target?.focus();
  }, []);

  return (
    <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-ink/45 p-4">
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cn(
          'flex max-h-full w-full flex-col overflow-hidden rounded-panel border border-hairline bg-panel text-ink shadow-overlay outline-none',
          size === 'lg' ? 'max-w-[52rem]' : 'max-w-[30rem]',
          className,
        )}
      >
        <header className="shrink-0 border-b border-hairline px-6 pt-5 pb-4">{header}</header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {actions && <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-hairline bg-subtle px-6 py-3">{actions}</footer>}
      </div>
    </div>
  );
}
