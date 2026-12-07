import type { CSSProperties } from 'react';

// The Civic Zero mark, traced from the team's chosen logo file (7 Dec 2026) and checked against it pixel for pixel
// (97% overlap; the rest is the JPEG's soft edge). The C is two ellipses, so the stroke thickens towards its ends,
// and each end is cut on a slant to a sharp tip; the zero is a rounded rectangle with a slot counter. It fills with
// the text colour: white on Signboard blue, Signboard blue on paper. Decorative unless given a label.

interface BrandMarkProps {
  /** Width and height in px. */
  size?: number;
  /** 'mark' draws the whole logo; 'ring' only the C, for the large bands behind the sign-in page. */
  part?: 'mark' | 'ring';
  /** An accessible name; without one the mark is hidden from screen readers, as the wordmark beside it says the name. */
  label?: string;
  className?: string;
  /** Placement for the large decorative bands, which are sized and offset in px. */
  style?: CSSProperties;
}

// Drawn in a 372-unit square, the logo file's own pixels around the mark.
const RING = 'M354.15 77.85A185.36 181.14 0 1 0 353.12 295.47L307.13 253.12A124.65 122.4 0 1 1 308.11 119.22Z';
const ZERO =
  'M193 98.5H210A56 56 0 0 1 266 154.5V218.5A56 56 0 0 1 210 274.5H193A56 56 0 0 1 137 218.5V154.5A56 56 0 0 1 193 98.5Z' +
  'M200.5 133.5H201.5A24.5 24.5 0 0 1 226 158V214A24.5 24.5 0 0 1 201.5 238.5H200.5A24.5 24.5 0 0 1 176 214V158A24.5 24.5 0 0 1 200.5 133.5Z';

/** Where the centre of the C sits in the mark's box, as a fraction of its size, so the bands can nest on it. */
export const RING_CENTRE_X = 205.45 / 372;
export const RING_CENTRE_Y = 186 / 372;
/** The C's inner width over its outer width: a band this much smaller fits exactly inside the last. */
export const RING_INNER_RATIO = 124.65 / 185.36;

/** Draws the Civic Zero mark in the current text colour. */
export function BrandMark({ size = 32, part = 'mark', label, className, style }: BrandMarkProps) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 372 372" fill="currentColor" className={className} style={style} {...a11y}>
      <path d={RING} />
      {part === 'mark' && <path d={ZERO} fillRule="evenodd" />}
    </svg>
  );
}
