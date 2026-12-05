// Whether this page can run the app's motion at all. GSAP's matchMedia asks the browser about prefers-reduced-motion
// through window.matchMedia; a page without it (jsdom in tests) gets no motion and shows every end state at once.

/** Says whether window.matchMedia exists, which gsap.matchMedia() needs before it can play or skip any motion. */
export function canMatchMedia(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}
