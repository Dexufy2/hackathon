// What a lazily loaded route shows while its code arrives: three still grey rows in a panel, no spinner and no pulse.
// Navigation may import only features, so this is plain markup without words; aria-busy tells assistive technology
// the region is still loading. A screen's rows fill the shell's main area; the shell's own rows fill the window.

/** Draws three still grey rows in a panel, filling the screen's area or, with page, the whole window. */
export function RouteLoading({ page = false }: { page?: boolean }) {
  const rows = (
    <div aria-busy="true" className="h-full min-h-0 rounded-panel border border-hairline bg-panel p-4">
      <div aria-hidden="true" className="grid gap-2">
        <span className="block h-11 rounded-control bg-disabled" />
        <span className="block h-11 rounded-control bg-disabled" />
        <span className="block h-11 rounded-control bg-disabled" />
      </div>
    </div>
  );
  return page ? <div className="h-dvh bg-paper p-gutter">{rows}</div> : rows;
}
