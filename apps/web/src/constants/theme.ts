import type { Outcome, Severity } from '@civic/core';

// Signboard tokens for TypeScript: colours for SVG and GSAP, the status set, and the motion rules.
// index.css holds the same colours as Tailwind classes (bg-signboard, text-ink, ...); theme.test.ts keeps them equal.
// Use a class wherever one fits; reach for these values only where a class can't go, such as an SVG fill or a tween.

/** Every Signboard colour, named as its CSS token (colors.policyPaper is --color-policy-paper). */
export const colors = {
  paper: '#F3F5F8',
  panel: '#FFFFFF',
  ink: '#15202E',
  signboard: '#0C4A8C',
  policyPaper: '#FAF7F0',
  draftViolet: '#5B3FA6',
  inkMuted: '#3F4A5A',
  control: '#7A8494',
  hairline: '#D5DAE1',
  clauseTab: '#E8E0CC',
  quoteFrame: '#8C8064',
  violetTint: '#F3F0FA',
  violetFrame: '#7C66C2',
  railSoft: '#C9D8EC',
  railHover: '#145AA5',
  railLine: '#3A6BA6',
  railFocus: '#FFD34D',
  signboardHover: '#093C72',
  selected: '#EEF3FA',
  selectedSoft: '#F4F8FD',
  subtle: '#F8F9FB',
  panelHover: '#F6F8FA',
  disabled: '#E9ECF0',
  disabledInk: '#5A6474',
  selection: '#CFE0F5',
  flowKept: '#E9ECF0',
  can: '#17693D',
  canTint: '#E6F2EA',
  blocked: '#B3261E',
  blockedTint: '#FCECEA',
  unknown: '#4F5B76',
  unknownTint: '#EDF0F6',
  notCovered: '#5C636E',
  notCoveredTint: '#F0F1F3',
  sideEffect: '#8A4F00',
  sideEffectTint: '#FFF3DC',
} as const;

// The status set. Every status shows its shape and its word; colour is only the third signal.
export type StatusTone = 'can' | 'blocked' | 'unknown' | 'notCovered' | 'sideEffect';

export const statusColors: Record<StatusTone, { ink: string; tint: string }> = {
  can: { ink: colors.can, tint: colors.canTint },
  blocked: { ink: colors.blocked, tint: colors.blockedTint },
  unknown: { ink: colors.unknown, tint: colors.unknownTint },
  notCovered: { ink: colors.notCovered, tint: colors.notCoveredTint },
  sideEffect: { ink: colors.sideEffect, tint: colors.sideEffectTint },
};

// Whole class names, written out so Tailwind finds them: text and icon colour, then the tint behind them.
export const statusClassNames: Record<StatusTone, { ink: string; tint: string }> = {
  can: { ink: 'text-can', tint: 'bg-can-tint' },
  blocked: { ink: 'text-blocked', tint: 'bg-blocked-tint' },
  unknown: { ink: 'text-unknown', tint: 'bg-unknown-tint' },
  notCovered: { ink: 'text-not-covered', tint: 'bg-not-covered-tint' },
  sideEffect: { ink: 'text-side-effect', tint: 'bg-side-effect-tint' },
};

/** The tone of each outcome. Not covered reads as neutral grey, never as a failure. */
export const outcomeTones: Record<Outcome, StatusTone> = {
  route_open: 'can', blocked: 'blocked', excluded: 'notCovered', unknown: 'unknown',
};

/** Severity is a three-bar meter plus its word: the bar count reads without colour. */
export const severityMeter: Record<Severity, { bars: 1 | 2 | 3; tone: StatusTone }> = {
  critical: { bars: 3, tone: 'blocked' },
  medium: { bars: 2, tone: 'sideEffect' },
  low: { bars: 1, tone: 'notCovered' },
};

// Motion: GSAP only, transform and opacity only, nothing on page load. Durations are in seconds, as GSAP takes them.
// Each entry is one of the five moments in the design direction; nothing else animates.
export const motion = {
  /** A Situation Map cell updates: its tint layer fades in, the new count cross-fades; at most once a second per cell. */
  cellUpdate: { tintDuration: 0.24, countDuration: 0.16, ease: 'power2.out', minIntervalMs: 1000 },
  /** Retest, Blocked to Can claim: the closure shrinks away, the route line draws through the stop, the tag cross-fades. */
  routeReopen: {
    closureDuration: 0.16, closureEase: 'power2.in',
    lineDuration: 0.36, lineEase: 'power3.out',
    tagDuration: 0.16, tagEase: 'power2.out',
    rowStagger: 0.06, maxAnimatedRows: 8,
  },
  /** An inline confirmation opens: its space opens at once, then the panel fades in and slides down 8 px. */
  confirmOpen: { duration: 0.2, ease: 'power2.out', fromY: -8 },
  /** A record changes, such as Marked as fixed: the status tag cross-fades and the Undo line fades in. Nothing moves. */
  recordChange: { duration: 0.16, ease: 'power2.out' },
  /** A step unlocks: the padlock cross-fades to an open circle. */
  stepUnlock: { duration: 0.2, ease: 'power2.out' },
  /** A step screen enters when switching routes: subtle vertical settle and fade at full motion. */
  screenEnter: { duration: 0.22, fromY: 6, ease: 'power2.out' },
} as const;

/** Full-motion media conditions kept for compatibility; the app always runs full motion. */
export const motionQueries = {
  full: 'all',
  reduced: 'not all',
} as const;
