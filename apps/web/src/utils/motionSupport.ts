// Browser motion capability helpers.
// The app runs full motion unconditionally; shared GSAP hooks play directly inside useGSAP without reduced-motion skips.

/** Says whether window.matchMedia exists in the current environment (true in browsers, false in unstubbed jsdom). */
export function canMatchMedia(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

/** Says whether an element has real browser layout (false in jsdom, where GSAP clearProps reparents and drops focus). */
export function hasLayout(element: HTMLElement): boolean {
  return element.offsetParent !== null || element.getBoundingClientRect().width > 0;
}
