import { DEFAULT_MICROSIM_COUNT } from '@civic/core';

const subjects = [
  'Income', 'Poverty', 'Population', 'Employment', 'Digital access',
  'Education', 'Healthcare', 'Inflation', 'Economy', 'Households',
];

const particles = Array.from({ length: 144 }, (_, index) => {
  const angle = index * Math.PI * (3 - Math.sqrt(5));
  const radius = 64 * Math.sqrt((index + .5) / 144);
  return {
    x: 100 + Math.cos(angle) * radius,
    y: 100 + Math.sin(angle) * radius,
    opacity: .4 + (index % 7) * .09,
  };
});

function ParticleField({ colour }: { colour: string }) {
  return particles.map(({ x, y, opacity }, index) => (
    <circle key={index} cx={x} cy={y} r={index % 9 === 0 ? 2 : 1.2} fill={colour} opacity={opacity} />
  ));
}

function StatisticalEngine() {
  return (
    <div className="relative z-10 flex flex-col items-center text-center">
      <svg aria-hidden="true" width="182" height="182" viewBox="0 0 200 200" className="h-auto w-full max-w-[182px] rounded-full bg-panel">
        <circle cx="100" cy="100" r="98" fill="#EDF5FC" stroke="#ABC8E2" />
        <circle cx="100" cy="100" r="80" fill="none" stroke="#ABC8E2" strokeOpacity=".6" />
        <ParticleField colour="#3679AD" />
        <circle cx="100" cy="100" r="32" fill="#123F69" />
        <text x="100" y="100" dy=".34em" textAnchor="middle" fill="white" fontSize="36">Σ</text>
      </svg>
      <h3 className="mt-2 text-lg font-semibold">Statistical engine</h3>
      <p className="mt-1 text-sm text-ink-muted">Sampling · Allocation · Weighting</p>
    </div>
  );
}

export function PopulationExhibition() {
  return (
    <section aria-labelledby="showcase-chapter" className="grid min-w-0 flex-1 overflow-hidden rounded-[10px] border border-hairline min-[900px]:grid-cols-[minmax(0,66fr)_minmax(0,34fr)]">
      <div className="flex min-w-0 flex-col justify-between gap-5 bg-panel p-[clamp(1.25rem,2.7vw,2.5rem)] text-ink">
        <div>
          <h2 id="showcase-chapter" className="text-[clamp(1.8rem,3.4vw,3.15rem)] leading-[1.04] font-semibold tracking-[-0.035em]">
            <span className="block">Real data.</span>
            <span className="block text-signboard">Mathematical precision.</span>
          </h2>
          <p className="mt-3 text-sm text-ink-muted">From Malaysia’s official statistics to a population we can simulate.</p>
        </div>
        <div className="relative grid items-center gap-6 min-[900px]:grid-cols-2">
          <svg aria-hidden="true" viewBox="0 0 400 120" preserveAspectRatio="none" className="pointer-events-none absolute top-[39%] right-[-2.5rem] left-[48%] hidden h-20 w-[calc(52%+2.5rem)] -translate-y-1/2 overflow-visible min-[900px]:block">
            <g fill="none" stroke="#9ABBD8" strokeWidth="1.3" vectorEffect="non-scaling-stroke">
              <path d="M0 12h28q17 0 30 15l19 21q10 12 24 12H395m-8-8 8 8-8 8" />
              <path d="M0 60h101M0 108h28q17 0 30-15l19-21q10-12 24-12" />
            </g>
            {[12, 60, 108].map((y) => <circle key={y} cx="2" cy={y} r="2" fill="#3679AD" />)}
          </svg>
          <div className="relative z-10">
            <h3 className="flex flex-wrap items-baseline gap-x-3 text-base font-semibold">
              <span className="text-[clamp(3rem,5.2vw,4.75rem)] leading-none text-signboard" style={{ fontFamily: 'system-ui, sans-serif' }}>13</span>
              <span>OpenDOSM datasets</span>
            </h3>
            <ul className="mt-3 flex max-w-[19rem] flex-wrap gap-1.5 text-xs text-ink-muted">
              {subjects.map((subject) => (
                <li key={subject} className="rounded border border-hairline bg-panel px-2 py-1">{subject}</li>
              ))}
            </ul>
          </div>
          <StatisticalEngine />
        </div>
        <dl className="grid grid-cols-3 gap-3 border-t border-hairline pt-3">
          <div><dt className="text-lg font-semibold text-signboard">16/16</dt><dd className="text-xs text-ink-muted">States and federal territories.</dd></div>
          <div><dt className="text-lg font-semibold text-signboard">100</dt><dd className="text-xs text-ink-muted">Income percentile bands per area.</dd></div>
          <div><dt className="text-lg font-semibold text-signboard">Reproducible</dt><dd className="text-xs text-ink-muted">Same inputs. Same population.</dd></div>
        </dl>
      </div>
      <div className="relative isolate grid min-h-56 min-w-0 place-items-center overflow-hidden bg-[#123F69] px-4 py-8 text-center text-white">
        <svg aria-hidden="true" viewBox="0 0 200 200" className="pointer-events-none absolute -right-16 -bottom-20 aspect-square w-[145%] opacity-30">
          <circle cx="100" cy="100" r="91" fill="none" stroke="#A1C5E5" strokeOpacity=".5" />
          <circle cx="100" cy="100" r="76" fill="none" stroke="#A1C5E5" strokeOpacity=".5" />
          <ParticleField colour="#B7D9F5" />
        </svg>
        <div className="relative">
          <p style={{ fontFamily: 'system-ui, sans-serif' }} className="text-[clamp(3rem,6.4vw,6.25rem)] leading-none font-semibold tracking-[-0.06em] tabular-nums">{DEFAULT_MICROSIM_COUNT.toLocaleString('en-MY')}</p>
          <h3 className="mt-3 text-lg font-semibold">Synthetic profiles</h3>
          <p className="mt-1 text-sm text-[#C9E0F3]">Mathematically generated.</p>
        </div>
      </div>
    </section>
  );
}
