import type { ReactElement, ReactNode, SVGProps } from 'react';

// The outcome signs, drawn as the approved direction shows them, so every outcome reads without colour: a solid
// circle with a tick, a stop-sign octagon with a cross, a square with a dash, and a dashed circle with a question mark,
// plus the open circle of a plain journey stop. Components take them through outcomeIcons. Signs are hidden from
// screen readers; the word beside them is the text. They take the text colour, and their ticks and crosses the panel white.

export type SignProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'viewBox'>;
export type Sign = (props: SignProps) => ReactElement;

/** Draws a sign's shapes on a 24 by 24 grid, hidden from screen readers. */
function SignFrame({ children, ...props }: SignProps & { children: ReactNode }) {
  return (
    <svg {...props} viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
  );
}

/** Can claim: a solid circle with a tick. */
export function CanClaimSign(props: SignProps) {
  return (
    <SignFrame {...props}>
      <circle cx="12" cy="12" r="10" fill="currentColor" />
      <path d="m7.8 12.4 2.8 2.8 5.6-6" fill="none" className="stroke-panel" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </SignFrame>
  );
}

/** Blocked: a stop-sign octagon with a cross. */
export function BlockedSign(props: SignProps) {
  return (
    <SignFrame {...props}>
      <polygon points="7.9,2 16.1,2 22,7.9 22,16.1 16.1,22 7.9,22 2,16.1 2,7.9" fill="currentColor" />
      <path d="m8.8 8.8 6.4 6.4m0-6.4-6.4 6.4" fill="none" className="stroke-panel" strokeWidth="2.4" strokeLinecap="round" />
    </SignFrame>
  );
}

/** Not covered by this policy: a square with a dash, which reads as neutral rather than as a failure. */
export function NotCoveredSign(props: SignProps) {
  return (
    <SignFrame {...props}>
      <rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8 12h8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </SignFrame>
  );
}

/** Unknown: a dashed circle with a question mark. */
export function UnknownSign(props: SignProps) {
  return (
    <SignFrame {...props}>
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="3.2 2.6" />
      <path d="M9.6 9.6a2.5 2.5 0 0 1 4.8.9c0 1.6-2.4 2.2-2.4 2.2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="16.4" r="1.2" fill="currentColor" />
    </SignFrame>
  );
}

/** A plain stop on a journey line: an open circle, for a step that doesn't apply or only informs. */
export function PlainStopSign(props: SignProps) {
  return (
    <SignFrame {...props}>
      <circle cx="12" cy="12" r="9" className="fill-panel" stroke="currentColor" strokeWidth="2" />
    </SignFrame>
  );
}
