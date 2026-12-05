import type { SVGProps } from 'react';

// The road-sign warning diamond with an exclamation mark, the sign of "Side effect of your change". Lucide has no
// diamond with a mark, so it is drawn here in lucide's own 24 px grid, 2 px round stroke, to sit beside its icons.

/** Draws the warning diamond with "!" in the current text colour. */
export function WarningDiamond(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M10.6 2.6a2 2 0 0 1 2.8 0l8 8a2 2 0 0 1 0 2.8l-8 8a2 2 0 0 1-2.8 0l-8-8a2 2 0 0 1 0-2.8z" />
      <path d="M12 8v5" />
      <path d="M12 16.5h.01" />
    </svg>
  );
}
