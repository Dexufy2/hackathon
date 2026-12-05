import { createCn } from 'cn/config';

// The class-name joiner every component uses: clsx-style joining (strings, conditions, objects, arrays) plus
// tailwind-merge-style conflict resolution, from the `cn` package's config entry. Out of the box the merger doesn't
// know the Signboard theme in index.css, so it reads a named text size such as text-meta as a colour and drops it next
// to text-ink. Registering each custom theme scale makes them merge exactly as Tailwind's own sizes do.

/** Joins class names and lets a later class win over an earlier one of the same kind, Signboard names included. */
export const cn = createCn({
  extend: {
    theme: {
      text: ['caption', 'meta', 'table', 'body', 'title', 'policy', 'policy-compact', 'section', 'screen', 'report', 'count'],
      radius: ['tag', 'control', 'panel'],
      shadow: ['overlay'],
      spacing: ['gutter', 'topbar'],
      container: ['rail', 'issue-list', 'side-panel', 'policy'],
      font: ['ui', 'policy', 'num', 'heading'],
    },
  },
});
