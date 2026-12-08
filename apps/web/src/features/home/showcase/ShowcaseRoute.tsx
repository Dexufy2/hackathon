import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { DEFAULT_MICROSIM_COUNT, generateStratifiedCitizens, type DataPack } from '@civic/core';
import { BrandMark } from '@components/BrandMark/BrandMark';
import { Button } from '@components/ui/button';
import { getDataPack } from '@services/populationApi';
import { cn } from '@utils/cn';
import { PopulationCanvas, type Point } from './PopulationCanvas';
import { PolicyDemo } from './PolicyDemo';
import { capabilities, dimensions, fact, groupOf, place, scopes, type Dimension, type Scope } from './showcaseData';
import './showcase.css';
import { chapters, useShowcasePage } from './showcaseNavigationState';

const colours = ['#cee6fb', '#83c5f0', '#70d9cf', '#e9d49f', '#adbedf', '#a5e5ff', '#f2f8ff'];
const headings = ['Malaysia, modelled in data.', 'Intelligence, multiplied.', 'AI investigates. Mathematics decides.'];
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
const technicalTitle = 'cursor-pointer text-sm font-semibold text-signboard';

function usePopulation() {
  const [pack, setPack] = useState<DataPack>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void getDataPack().then((result) => {
      if (!live) return;
      if (result.ok) setPack(result.data);
      else setFailed(true);
    });
    return () => { live = false; };
  }, [attempt]);
  return { pack, failed, retry: () => { setFailed(false); setAttempt((value) => value + 1); } };
}

export function ShowcaseRoute() {
  const { page, go } = useShowcasePage();
  const { pack, failed, retry } = usePopulation();
  const [dimension, setDimension] = useState<Dimension>('Income');
  const [scope, setScope] = useState<Scope>('Whole Malaysia');
  const [visibleProfile, setVisibleProfile] = useState(0);
  const [capability, setCapability] = useState(2);
  const [amended, setAmended] = useState(false);
  const profiles = useMemo(() => {
    if (!pack) return [];
    const states = pack.states.filter((state) => scope === 'Whole Malaysia' || (state.region === 'east') === (scope === 'East Malaysia'));
    return generateStratifiedCitizens({ dataPack: pack, states: states.map((state) => state.code), count: 1000, seed: 'civic-zero-showcase', version: 1, lightweight: true });
  }, [pack, scope]);
  const grouping = useMemo(() => {
    const groups = [...new Set(profiles.map((profile) => groupOf(profile, dimension)))].sort();
    const indices = new Map(groups.map((group, index) => [group, index]));
    const columns = Math.min(4, groups.length);
    const rows = Math.ceil(groups.length / columns);
    const points = profiles.map((profile, index): Point => {
      const group = indices.get(groupOf(profile, dimension)) ?? 0;
      const row = Math.floor(group / columns);
      const inRow = Math.min(columns, groups.length - row * columns);
      const angle = index * 2.399963;
      const scramble = Math.imul(index + 1, 0x85ebca6b);
      const radialSeed = Math.imul(scramble ^ (scramble >>> 16), 0xc2b2ae35);
      const radius = Math.sqrt(((radialSeed ^ (radialSeed >>> 13)) >>> 0) / 0x100000000);
      return {
        x: .5 + ((group % columns) - (inRow - 1) / 2) * .76 / columns + .36 / columns * radius * Math.cos(angle),
        y: .49 + (row - (rows - 1) / 2) * .63 / rows + .27 / Math.max(rows, 2) * radius * Math.sin(angle),
        color: colours[group % colours.length]!,
        radius: index === visibleProfile ? 4 : 1.55,
      };
    });
    return { groups, points };
  }, [profiles, dimension, visibleProfile]);

  const active = profiles[visibleProfile % Math.max(1, profiles.length)];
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
      <div className="grid flex-1 items-stretch gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] design:gap-8">
        <section aria-labelledby="showcase-chapter" className="flex flex-col justify-center gap-4 py-2">
          <p className="text-xs font-semibold tracking-widest text-signboard uppercase">0{page + 1} / {chapters[page]}</p>
          <h2 id="showcase-chapter" className="max-w-[14ch] text-[clamp(2.125rem,3.3vw,3rem)] leading-[1.04] font-semibold tracking-[-0.035em] text-ink">{headings[page]}</h2>
          {page === 0 && (
            <>
              <p className="max-w-[32ch] text-base text-ink-muted">Real demographic intelligence, grounded in official OpenDOSM data.</p>
              <div>
                <p className="font-num text-[clamp(4rem,6vw,6rem)] leading-none font-semibold tracking-[-0.075em] text-signboard">{DEFAULT_MICROSIM_COUNT.toLocaleString('en-MY')}</p>
                <p className="mt-1 text-sm font-semibold text-ink">Synthetic household evaluations</p>
              </div>
              <p className="max-w-[40ch] text-sm leading-relaxed text-ink-muted">Deterministic policy rules and household-weighted estimates across all 16 states and federal territories.</p>
              <details className="max-w-[44ch] border-t border-hairline pt-2">
                <summary className={technicalTitle}>Data and methodology <ChevronDown aria-hidden="true" className="inline size-4" /></summary>
                <div className="mt-2 space-y-2 text-xs leading-relaxed text-ink-muted">
                  <p>The data-pack builder uses 13 OpenDOSM datasets. Inputs include HIES income percentiles, household counts, poverty, population by age, labour and internet access. Education, health, prices and economic indicators provide state context.</p>
                  <p>Largest-remainder allocation starts from <strong>sample count × state households ÷ total households</strong>. Seeded sampling draws within each income percentile band. Each simulated result carries <strong>state households ÷ sampled profiles in that state</strong> as its weight.</p>
                  <p>Household type and counter access are model assumptions. The explorer draws 1,000 demonstration profiles with the same generator. The production evaluation runs 10,000 profiles for a public population.</p>
                </div>
              </details>
            </>
          )}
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
            <PopulationCanvas visible={page !== 2} points={page === 0 ? grouping.points : page === 1 ? swarmPoints : convergence} onSelect={page === 0 ? setVisibleProfile : undefined} />
          </div>
          {page === 0 && (
            <section aria-label="Population explorer" className="pointer-events-none relative flex h-full min-h-[390px] flex-col justify-between p-4 design:p-5">
              <div className="pointer-events-auto self-start">
                <div className="flex flex-wrap gap-1" aria-label="Group profiles by">
                  {dimensions.map((item) => (
                    <button type="button" key={item} aria-pressed={dimension === item} onClick={() => setDimension(item)} className={cn('cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-semibold', dimension === item ? 'border-white bg-white text-signboard' : 'border-white/35 bg-[#123F69] text-white hover:bg-signboard')}>
                      {item}
                    </button>
                  ))}
                </div>
                <label className="mt-2 flex items-center gap-2 text-xs text-white/85">Scope
                  <select value={scope} onChange={(event) => { setScope(event.target.value as Scope); setVisibleProfile(0); }} className="rounded border border-white/35 bg-[#123F69] px-2 py-1.5 text-white">
                    {scopes.map((item) => <option key={item}>{item}</option>)}
                  </select>
                </label>
              </div>
              {!active && (
                <div className="pointer-events-auto self-center text-center text-sm">
                  {failed ? <Button variant="outline" onClick={retry}>Retry OpenDOSM data</Button> : <p role="status">Loading population data…</p>}
                </div>
              )}
              {active && (
                <div className="pointer-events-auto rounded-lg border border-white/20 bg-[#123F69] px-3 py-2.5">
                  {grouping.groups.length <= 5 && (
                    <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/80">
                      {grouping.groups.map((group, index) => <span key={group} className="flex items-center gap-1"><span className="size-1.5 rounded-full" style={{ backgroundColor: colours[index % colours.length] }} />{group}</span>)}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <p aria-live="polite" className="text-xs leading-snug text-white">
                      <strong>{place(active)}</strong> · {Number(fact(active, 'age'))} years · RM{Number(fact(active, 'householdIncome')).toLocaleString('en-MY')} monthly
                      <span className="block text-white/75">{groupOf(active, dimension)} · Profile {visibleProfile + 1} of {profiles.length} synthetic profiles</span>
                    </p>
                    <button type="button" onClick={() => setVisibleProfile((index) => (index + 1) % profiles.length)} className="cursor-pointer whitespace-nowrap rounded-md border border-white/40 px-2 py-1.5 text-xs hover:bg-signboard">Next profile</button>
                  </div>
                </div>
              )}
            </section>
          )}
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
      </div>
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
