import type { CSSProperties } from 'react';

// The Civic Zero mark: an open C around a rounded zero, traced from the team's chosen logo (7 Dec 2026). The C is
// the heavier stroke and its ends are cut along the radius; the zero is a pill with a narrow counter. It fills with
// the text colour, so it reads as Ink on paper and white on the blue rail. Decorative unless given a label.

interface BrandMarkProps {
  /** Width and height in px. */
  size?: number;
  /** 'mark' draws the whole logo; 'ring' only the C, for the large cropped watermark behind the sign-in page. */
  part?: 'mark' | 'ring';
  /** An accessible name; without one the mark is hidden from screen readers, as the wordmark beside it says the name. */
  label?: string;
  className?: string;
  /** Placement for the large decorative bands, which are sized and offset in px. */
  style?: CSSProperties;
}

// Geometry on a 64-unit square: the C is centred at (34.5, 32), outer radius 30, inner 20.5, open 36° each side of
// the horizontal, so the whole mark sits optically centred although the C is open on the right.
const RING = 'M58.77 14.36A30 30 0 1 0 58.77 49.64L51.08 44.05A20.5 20.5 0 1 1 51.08 19.95Z';
const ZERO =
  'M33 17H36A9 9 0 0 1 45 26V37A9 9 0 0 1 36 46H33A9 9 0 0 1 24 37V26A9 9 0 0 1 33 17Z' +
  'M30.25 26.5A4.25 4.25 0 0 1 38.75 26.5V36.5A4.25 4.25 0 0 1 30.25 36.5Z';

/** Draws the Civic Zero mark in the current text colour. */
export function BrandMark({ size = 32, part = 'mark', label, className, style }: BrandMarkProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="currentColor" className={className} style={style} {...a11y}>
      <path d={RING} />
      {part === 'mark' && <path d={ZERO} fillRule="evenodd" />}
    </svg>
  );
}
