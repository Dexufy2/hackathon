import { useEffect, useState } from 'react';

// Tracks which report section heading is currently in view so the frameless editorial Contents outline can highlight
// the reader's position without interfering with print or test environments lacking IntersectionObserver.

/** Returns the headingId of the report section currently closest to the top of the viewport. */
export function useActiveSection(headingIds: readonly string[]): string | undefined {
  const [active, setActive] = useState<string | undefined>(headingIds[0]);
  const key = headingIds.join(',');

  useEffect(() => {
    const ids = key ? key.split(',') : [];
    if (ids.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((node): node is HTMLElement => node !== null);
    if (elements.length === 0) return;

    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        const firstVisible = ids.find((id) => visible.has(id));
        if (firstVisible) setActive(firstVisible);
      },
      { rootMargin: '-88px 0px -60% 0px', threshold: 0 },
    );

    for (const element of elements) observer.observe(element);
    return () => observer.disconnect();
  }, [key]);

  return active ?? headingIds[0];
}
