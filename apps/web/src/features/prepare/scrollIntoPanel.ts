// Brings a focused clause into view cleanly: scrolls the nearest pane body if it actually scrolls internally,
// otherwise scrolls the page naturally (respecting html's scroll-padding-top for the sticky top bar).

/** Brings an element into view inside its scrolling pane body or the natural document viewport. */
export function scrollIntoPanel(element: HTMLElement): void {
  const body = element.closest<HTMLElement>('[data-slot="pane-body"]');
  if (body && body.scrollHeight > body.clientHeight + 1) {
    body.scrollTop += element.getBoundingClientRect().top - body.getBoundingClientRect().top;
    return;
  }
  if (typeof element.scrollIntoView === 'function') {
    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
