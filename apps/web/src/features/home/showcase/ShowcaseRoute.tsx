import { useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { BrandMark } from '@components/BrandMark/BrandMark';
import { Button } from '@components/ui/button';
import { cn } from '@utils/cn';
import { PopulationCanvas, type Point } from './PopulationCanvas';
import { PopulationExhibition } from './PopulationExhibition';
import { PolicyDemo } from './PolicyDemo';
import { capabilities } from './showcaseData';
import './showcase.css';
import { chapters, useShowcasePage } from './showcaseNavigationState';

const headings = ['Intelligence, multiplied.', 'AI investigates. Mathematics decides.'];
const captions = ['The foundation of Civic Zero.', 'The intelligence of Civic Zero.', 'The impact of Civic Zero.'];
const next = ['Explore intelligence', 'See the impact', 'Start a policy check'];
const swarmPoints = Array.from({ length: 100 }, (_, index): Point => {
  const angle = index * 2.399963;
  const radius = 0.12 + (index % 13) / 72;
  return { x: .5 + radius * Math.cos(angle) * 1.25, y: .43 + radius * Math.sin(angle), color: '#9cceed', radius: 1.5 };
});
const networkNodes = capabilities.map((_, index) => {
  const angle = index * Math.PI / 4 - Math.PI / 2;
  return { x: .5 + .31 * Math.cos(angle), y: .43 + .27 * Math.sin(angle) };
});
const convergence = swarmPoints.map((point, index) => ({
  ...point,
  x: .5 + ((index % 5) - 2) * .035,
  y: .46 + (point.y - .46) * .15,
}));
const blueSurface = 'relative min-h-[390px] overflow-hidden rounded-[10px] border border-signboard bg-[#123F69] text-white';

export function ShowcaseRoute() {
  const { page, go } = useShowcasePage();
  const [capability, setCapability] = useState(2);
  const [amended, setAmended] = useState(false);
  const selected = capabilities[capability]!;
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
      {page === 0 ? <PopulationExhibition /> : <div className="grid flex-1 items-stretch gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] design:gap-8">
        <section aria-labelledby="showcase-chapter" className="flex flex-col justify-center gap-4 py-2">
          <p className="text-xs font-semibold tracking-widest text-signboard uppercase">0{page + 1} / {chapters[page]}</p>
          <h2 id="showcase-chapter" className="max-w-[14ch] text-[clamp(2.125rem,3.3vw,3rem)] leading-[1.04] font-semibold tracking-[-0.035em] text-ink">{headings[page - 1]}</h2>
          {page === 1 && (
            <>
              <p className="max-w-[34ch] text-base text-ink-muted">Specialised models read documents, investigate edge cases and propose changes through Amazon Bedrock.</p>
              <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
                <div>
                  <p className="font-num text-[clamp(4rem,6vw,6rem)] leading-none font-semibold tracking-[-0.07em] text-signboard">100</p>
                  <p className="mt-1 text-sm font-semibold text-ink">Seeded first-round cases</p>
                </div>
                <div className="border-l border-hairline pl-5">
                  <p className="font-num text-[clamp(3rem,4.5vw,4rem)] leading-none font-semibold tracking-[-0.06em] text-signboard">24</p>
                  <p className="mt-1 max-w-[15ch] text-xs font-semibold text-ink">PDF page cap for AI vision fallback</p>
                </div>
              </div>
              <p className="max-w-[40ch] text-sm leading-relaxed text-ink-muted">Nova 2 Lite enriches case narratives in batches of 10, with up to three batches in flight. Later rounds can add validated edge cases.</p>
              <p className="text-xs text-ink-muted">Haiku reads flagged PDF pages after local text extraction. Select a node to trace an AI capability.</p>
            </>
          )}
          {page === 2 && (
            <>
              <p className="max-w-[36ch] text-base text-ink-muted">Two complementary intelligence engines. One objective: better public policy.</p>
              <div className="divide-y divide-hairline border-y border-hairline">
                <div className="py-3"><p className="text-xs font-semibold tracking-wide text-signboard uppercase">Mathematical engine</p><p className="mt-1 text-lg font-semibold text-ink">Who qualifies?</p></div>
                <div className="py-3"><p className="text-xs font-semibold tracking-wide text-signboard uppercase">Artificial intelligence</p><p className="mt-1 text-lg font-semibold text-ink">Who might still be left behind?</p></div>
              </div>
              <p className="text-sm font-semibold text-signboard">Identify. Refine. Retest.</p>
              <p className="max-w-[32ch] text-sm text-ink-muted">We test software before releasing it. Why not public policies?</p>
            </>
          )}
        </section>

        <div className={cn(blueSurface, page === 2 && 'border-hairline bg-panel text-ink')}>
          <div className={cn('absolute inset-0 transition-opacity duration-[620ms] motion-reduce:transition-none', page === 2 && 'pointer-events-none opacity-0')}>
            <PopulationCanvas visible={page !== 2} points={page === 1 ? swarmPoints : convergence} />
          </div>
          {page === 1 && (
            <section aria-label="Intelligence network" className="relative flex h-full min-h-[390px] flex-col justify-between">
              <p className="pointer-events-none relative z-10 p-4 text-xs font-semibold tracking-wide text-white/85">100 seeded cases · {capabilities.length} capabilities shown</p>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
                <ellipse cx="50" cy="43" rx="31" ry="27" fill="none" stroke="#a5c6e5" strokeWidth=".22" strokeOpacity=".55" />
                <ellipse cx="50" cy="43" rx="22" ry="19" fill="none" stroke="#a5c6e5" strokeWidth=".2" strokeOpacity=".3" />
                {networkNodes.map((point, index) => (
                  <line key={index} x1="50" y1="43" x2={point.x * 100} y2={point.y * 100} stroke={capability === index ? '#d4f5ff' : '#8bb8dc'} strokeOpacity={capability === index ? 1 : .45} strokeWidth={capability === index ? .38 : .2} />
                ))}
              </svg>
              <BrandMark size={67} className="pointer-events-none absolute top-[43%] left-1/2 -translate-1/2 text-white" />
              {networkNodes.map((point, index) => (
                <button key={capabilities[index]?.name} type="button" aria-label={capabilities[index]?.name} aria-pressed={capability === index} onMouseEnter={() => setCapability(index)} onFocus={() => setCapability(index)} onClick={() => setCapability(index)} style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} className={cn('absolute z-10 grid size-9 -translate-1/2 cursor-pointer place-items-center rounded-full border text-xs font-semibold transition-colors', capability === index ? 'border-white bg-white text-signboard' : 'border-white/55 bg-[#123F69] text-white hover:bg-signboard')}>
                  {index + 1}
                </button>
              ))}
              <div aria-live="polite" className="relative z-20 mx-3 mb-3 grow-0 rounded-lg border border-white/20 bg-[#123F69] px-3 py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <h3 className="text-sm font-semibold">{selected.name}</h3>
                  <p className="text-xs text-white/85">{selected.model}</p>
                </div>
                <p className="mt-1 text-xs text-white/75"><strong>Input</strong> · {selected.input}</p>
                <p className="text-xs text-white/95"><strong>Output</strong> · {selected.output}</p>
              </div>
            </section>
          )}
          {page === 2 && <div className="showcase-demo-enter relative h-full"><PolicyDemo amended={amended} onChange={setAmended} /></div>}
        </div>
      </div>}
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
