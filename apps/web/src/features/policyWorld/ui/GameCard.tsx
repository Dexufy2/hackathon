import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@utils/cn';
import { useCardMotion } from './useCardMotion';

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
  /** Dock position over the town: centered modal or right-docked so the 3D town stays visible. */
  dock?: 'center' | 'right';
  className?: string;
}

/** Draws a card over the town with a pinned header, a scrolling body and a pinned action bar. */
export function GameCard({ labelledBy, header, children, actions, size = 'lg', dock = 'center', className }: GameCardProps) {
  const card = useRef<HTMLDivElement>(null);
  useCardMotion(card);
  useEffect(() => {
    const target = card.current?.querySelector<HTMLElement>('[data-autofocus]') ?? card.current;
    target?.focus();
  }, []);

  return (
    <div
      className={cn(
        'pointer-events-auto absolute inset-0 z-30 grid grid-rows-[minmax(0,1fr)] p-2 sm:p-4',
        dock === 'right' ? 'place-items-center justify-items-end bg-ink/20' : 'place-items-center bg-ink/45',
      )}
    >
      <div
        ref={card}
        role="dialog"
        onKeyDown={(event) => {
          if (event.key !== 'Tab') return;
          const buttons = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"])');
          const first = buttons[0];
          const last = buttons[buttons.length - 1];
          if (event.shiftKey && (event.target === first || event.target === event.currentTarget)) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && event.target === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cn(
          'flex max-h-full w-full flex-col overflow-hidden rounded-panel border border-hairline bg-panel text-ink shadow-overlay outline-none',
          dock === 'right' ? 'max-w-[36rem]' : size === 'lg' ? 'max-w-[52rem]' : 'max-w-[30rem]',
          className,
        )}
      >
        <header className="shrink-0 border-b border-hairline px-4 py-3 sm:px-6 sm:pt-5 sm:pb-4">{header}</header>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-5">{children}</div>
        {actions && <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-hairline bg-subtle px-4 py-3 sm:px-6 max-sm:[&_button]:h-auto max-sm:[&_button]:min-h-10 max-sm:[&_button]:whitespace-normal">{actions}</footer>}
      </div>
    </div>
  );
}
