import type { KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '@components/ui/button';
import { HumanTransformation } from './HumanTransformation';
import { IntelligenceAtlas } from './IntelligenceAtlas';
import { PopulationExhibition } from './PopulationExhibition';
import { useShowcasePage } from './showcaseNavigationState';

const captions = ['The foundation of Civic Zero.', 'The intelligence behind Civic Zero.', 'Making public policy work for everyone.'];
const next = ['Explore intelligence', 'Explore human impact', 'Start a policy check'];

export function ShowcaseRoute() {
  const { page, go } = useShowcasePage();
  const onArrow = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if ((event.target as HTMLElement).closest('button,a,input,select,textarea,summary,[contenteditable]')) return;
    const target = event.key === 'ArrowLeft' ? page - 1 : event.key === 'ArrowRight' ? page + 1 : page;
    if (target < 0 || target > 2 || target === page) return;
    event.preventDefault();
    go(target);
  };

  return (
    <div tabIndex={0} onKeyDown={onArrow} role="region" aria-label="Technology showcase. Use left and right arrow keys to change pages." className="flex min-h-[calc(100dvh-var(--spacing-topbar)-4rem)] flex-col gap-5 design:px-3">
      {page === 0 ? <PopulationExhibition /> : page === 1 ? <IntelligenceAtlas /> : <HumanTransformation />}
      <footer className="flex min-h-13 items-center justify-between gap-3 border-t border-hairline">
        <Button variant="ghost" size="sm" disabled={page === 0} onClick={() => go(page - 1)}><ArrowLeft aria-hidden="true" /> Previous</Button>
        <p className="text-center text-xs text-ink-muted">{captions[page]}</p>
        {page === 2
          ? <Button asChild><Link to="/new">{next[page]} <ArrowRight aria-hidden="true" /></Link></Button>
          : <Button onClick={() => go(page + 1)}>{next[page]} <ArrowRight aria-hidden="true" /></Button>}
      </footer>
    </div>
  );
}
