// The Civic Zero mark: an open C around a rounded zero, drawn from the team's chosen logo (7 Dec 2026). It takes the
// text colour, so it reads as Ink on paper and white on the blue rail. Decorative unless given a label.

interface BrandMarkProps {
  /** Width and height in px. */
  size?: number;
  /** An accessible name; without one the mark is hidden from screen readers, as the wordmark beside it says the name. */
  label?: string;
  className?: string;
}

/** Draws the Civic Zero mark in the current text colour. */
export function BrandMark({ size = 32, label, className }: BrandMarkProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} {...a11y}>
      <path d="M48.26 15.74 A23 23 0 1 0 48.26 48.26" stroke="currentColor" strokeWidth="10" />
      <rect x="24.75" y="20.75" width="14.5" height="22.5" rx="7.25" stroke="currentColor" strokeWidth="5.5" />
    </svg>
  );
}
