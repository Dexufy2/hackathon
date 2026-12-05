// Brings an element to the top of the panel body that scrolls it. Only that body moves: scrollIntoView would also
// scroll every scrolling box around it, the screen's <main> included, which must never move.

/** Scrolls the panel body holding the element so the element sits at its top; does nothing outside a panel. */
export function scrollIntoPanel(element: HTMLElement): void {
  const body = element.closest<HTMLElement>('[data-slot="pane-body"]');
  if (!body) return;
  body.scrollTop += element.getBoundingClientRect().top - body.getBoundingClientRect().top;
}
