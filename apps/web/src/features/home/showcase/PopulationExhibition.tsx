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

function StatisticalEngine() {
  return (
    <div className="flex flex-col items-center self-center text-center">
      <svg aria-hidden="true" width="200" height="200" viewBox="0 0 200 200" className="w-full max-w-[200px]">
        {[74, 86, 98].map((radius) => (
          <circle key={radius} cx="100" cy="100" r={radius} fill="none" stroke="#B9DAF6" strokeOpacity=".24" />
        ))}
        {particles.map(({ x, y, opacity }, index) => (
          <circle key={index} cx={x} cy={y} r={index % 9 === 0 ? 2 : 1.2} fill="#D2EBFF" opacity={opacity} />
        ))}
      </svg>
      <h3 className="mt-3 text-lg font-semibold">Statistical engine</h3>
      <p className="mt-1 text-sm text-[#C9E0F3]">Sampling · Allocation · Weighting</p>
    </div>
  );
}

function DataFlow() {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 20" className="w-full self-center">
      <path d="M0 10h61m-6-5 6 5-6 5" fill="none" stroke="#A5CCE9" strokeOpacity=".68" />
      <circle cx="4" cy="10" r="2" fill="#D2EBFF" />
    </svg>
  );
}

export function PopulationExhibition() {
  return (
    <section aria-labelledby="showcase-chapter" className="flex min-w-0 flex-1 flex-col justify-between gap-5 rounded-[10px] bg-[#123F69] p-[clamp(1.25rem,3vw,2.75rem)] text-white">
      <div>
        <h2 id="showcase-chapter" className="text-[clamp(1.8rem,3.3vw,3.1rem)] leading-tight font-semibold tracking-[-0.035em]">Real data. Mathematical precision.</h2>
        <p className="mt-2 text-base text-[#C9E0F3]">From Malaysia’s official statistics to a population we can simulate.</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,.2fr)_minmax(0,1fr)_minmax(0,.2fr)_minmax(0,1fr)] items-center gap-[clamp(.4rem,1vw,1rem)]">
        <div>
          <h3 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold">
            <span className="text-4xl leading-none">13</span> OpenDOSM datasets
          </h3>
          <ul className="mt-4 grid grid-cols-2 gap-x-2 gap-y-2 text-sm text-[#C9E0F3]">
            {subjects.map((subject) => <li key={subject}>{subject}</li>)}
          </ul>
        </div>
        <DataFlow />
        <StatisticalEngine />
        <DataFlow />
        <div className="min-w-0 text-right">
          <p style={{ fontFamily: 'system-ui, sans-serif' }} className="text-[clamp(2.2rem,6vw,6rem)] leading-none font-semibold tracking-[-0.06em] tabular-nums">{DEFAULT_MICROSIM_COUNT.toLocaleString('en-MY')}</p>
          <h3 className="mt-3 text-lg font-semibold">Synthetic profiles</h3>
          <p className="mt-1 text-sm text-[#C9E0F3]">Mathematically generated.</p>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-3 border-t border-white/25 pt-4">
        <div><dt className="text-lg font-semibold">16/16</dt><dd className="text-sm text-[#C9E0F3]">States and federal territories.</dd></div>
        <div><dt className="text-lg font-semibold">100</dt><dd className="text-sm text-[#C9E0F3]">Income percentile bands per area.</dd></div>
        <div><dt className="text-lg font-semibold">Reproducible</dt><dd className="text-sm text-[#C9E0F3]">Same inputs. Same population.</dd></div>
      </dl>
    </section>
  );
}
