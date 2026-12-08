import { cn } from '@utils/cn';
import { chapters, useShowcasePage } from './showcaseNavigationState';

export function ShowcaseHeader() {
  const { page, go } = useShowcasePage();
  return (
    <nav aria-label="Showcase pages" className="flex items-center gap-1">
      {chapters.map((title, index) => (
        <button type="button" key={title} onClick={() => go(index)} aria-label={title} aria-current={page === index ? 'page' : undefined} className="grid size-9 cursor-pointer place-items-center rounded-full hover:bg-selected-soft">
          <span className={cn('size-2.5 rounded-full border border-signboard', page === index ? 'bg-signboard' : 'bg-panel')} />
        </button>
      ))}
    </nav>
  );
}

export function ShowcasePosition() {
  const { page } = useShowcasePage();
  return <span aria-label={`Page ${page + 1} of 3`} className="font-num text-sm text-ink-muted tabular-nums">0{page + 1} / 03</span>;
}
