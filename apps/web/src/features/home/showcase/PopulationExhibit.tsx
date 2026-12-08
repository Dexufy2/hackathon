import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Database, Equal, Users } from 'lucide-react';
import { DEFAULT_MICROSIM_COUNT, generateStratifiedCitizens, type Citizen, type DataPack } from '@civic/core';
import { getDataPack } from '@services/populationApi';
import { PopulationCanvas, type Point } from './PopulationCanvas';
import { dimensions, fact, groupOf, place, scopes, type Dimension, type Scope } from './showcaseData';

const colours = ['#cee6fb', '#83c5f0', '#70d9cf', '#e9d49f', '#adbedf', '#a5e5ff', '#f2f8ff'];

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

export function PopulationExhibit() {
  const { pack, failed, retry } = usePopulation();
  const [dimension, setDimension] = useState<Dimension | 'All profiles'>('All profiles');
  const [scope, setScope] = useState<Scope>('Whole Malaysia');
  const [visibleProfile, setVisibleProfile] = useState(0);
  const profiles = useMemo(() => {
    if (!pack) return [];
    const states = pack.states.filter((state) => scope === 'Whole Malaysia' || (state.region === 'east') === (scope === 'East Malaysia'));
    return generateStratifiedCitizens({ dataPack: pack, states: states.map((state) => state.code), count: 1000, seed: 'civic-zero-showcase', version: 1, lightweight: true });
  }, [pack, scope]);
  const grouping = useMemo(() => {
    const classify = (profile: Citizen) => dimension === 'All profiles' ? dimension : groupOf(profile, dimension);
    const groups = [...new Set(profiles.map(classify))].sort();
    const indices = new Map(groups.map((group, index) => [group, index]));
    const columns = Math.min(4, groups.length);
    const rows = Math.ceil(groups.length / Math.max(1, columns));
    const points = profiles.map((profile, index): Point => {
      const group = indices.get(classify(profile)) ?? 0;
      const row = Math.floor(group / columns);
      const inRow = Math.min(columns, groups.length - row * columns);
      const angle = index * 2.399963;
      const scramble = Math.imul(index + 1, 0x85ebca6b);
      const radialSeed = Math.imul(scramble ^ (scramble >>> 16), 0xc2b2ae35);
      const radius = Math.sqrt(((radialSeed ^ (radialSeed >>> 13)) >>> 0) / 0x100000000);
      return {
        x: .5 + ((group % columns) - (inRow - 1) / 2) * .76 / columns + (groups.length === 1 ? .43 : .36 / columns) * radius * Math.cos(angle),
        y: .49 + (row - (rows - 1) / 2) * .63 / rows + (groups.length === 1 ? .40 : .27 / rows) * radius * Math.sin(angle),
        color: colours[group % colours.length]!,
        radius: index === visibleProfile ? 4 : 1.55,
      };
    });
    return { groups, points };
  }, [profiles, dimension, visibleProfile]);

  const active = profiles[visibleProfile % Math.max(1, profiles.length)];
  const [built, setBuilt] = useState(false);

  return (
    <section className="population-exhibit" aria-label="Population intelligence">
      <div className="population-switch" role="group" aria-label="Population view">
        <button type="button" aria-pressed={!built} onClick={() => setBuilt(false)}>Population explorer</button>
        <button type="button" aria-pressed={built} onClick={() => setBuilt(true)}>How it’s built</button>
      </div>
      {built ? <PopulationPipeline /> : (
        <div className="population-explorer">
          <div className="population-intro">
            <h2>Before a policy reaches Malaysia, we bring Malaysia to the policy.</h2>
            <div>
              <p className="population-stat">{DEFAULT_MICROSIM_COUNT.toLocaleString('en-MY')}</p>
              <p className="population-stat-label">Synthetic household evaluations</p>
            </div>
            <p className="population-note">Explore 1,000 demonstration profiles drawn with the same generator used for the 10,000 evaluations in a standard public-population run.</p>
          </div>
          <div className="population-field">
            <div className="population-controls">
              <div role="group" aria-label="Group profiles by">
                {(['All profiles', ...dimensions] as const).map((item) => (
                  <button type="button" key={item} aria-pressed={dimension === item} onClick={() => setDimension(item)}>{item}</button>
                ))}
              </div>
              <label>Scope
                <select value={scope} onChange={(event) => { setScope(event.target.value as Scope); setVisibleProfile(0); }}>
                  {scopes.map((item) => <option key={item}>{item}</option>)}
                </select>
              </label>
            </div>
            <div className="population-cloud">
              <div className="population-rings" aria-hidden="true"><span /><span /><span /></div>
              <PopulationCanvas visible points={grouping.points} onSelect={setVisibleProfile} />
              {!active && (
                <div className="population-feedback">
                  {failed ? <button type="button" onClick={retry}>Retry OpenDOSM data</button> : <p role="status">Loading population data…</p>}
                </div>
              )}
            </div>
            {active && (
              <div className="population-inspection">
                <p aria-live="polite">
                  <strong>{place(active)}</strong> · {Number(fact(active, 'age'))} years · RM{Number(fact(active, 'householdIncome')).toLocaleString('en-MY')} monthly
                  <span>{dimension !== 'All profiles' && `${groupOf(active, dimension)} · `}Profile {visibleProfile + 1} of {profiles.length}</span>
                </p>
                <button type="button" onClick={() => setVisibleProfile((index) => (index + 1) % profiles.length)}>Next profile <ArrowRight size={14} aria-hidden="true" /></button>
              </div>
            )}
          </div>
        </div>
      )}
      <dl className="population-credibility">
        <div><dt>OpenDOSM</dt><dd>Official data foundation</dd></div>
        <div><dt>16</dt><dd>States and federal territories</dd></div>
        <div><dt>Deterministic</dt><dd>Policy computation</dd></div>
      </dl>
    </section>
  );
}

const stages = [
  {
    label: 'OpenDOSM', icon: Database, heading: 'Official statistics anchor the model.',
    detail: 'The data pack draws on 13 OpenDOSM datasets. Household income percentiles and counts anchor the sample. Population by age, poverty, labour and internet access inform the model. Education, health, prices and economic indicators add state context.',
  },
  {
    label: 'Synthetic population', icon: Users, heading: 'Build a reproducible population.',
    detail: 'The generator allocates profiles in proportion to state household counts using the largest-remainder method. Seeded sampling draws incomes within percentile bands. Household type and counter access are model assumptions.',
  },
  {
    label: 'Mathematical engine', icon: Equal, heading: 'Apply the same rules to every profile.',
    detail: 'The journey engine applies policy rules to each profile’s facts. Each outcome is weighted by the state’s household count divided by its sampled profile count. A standard run evaluates 10,000 profiles. The explorer generates a separate 1,000-profile demonstration sample with the same sampler.',
  },
] as const;

function PopulationPipeline() {
  const [stage, setStage] = useState(0);
  const selected = stages[stage]!;
  return (
    <div className="population-pipeline">
      <div className="population-stages" role="group" aria-label="Population modelling stages">
        {stages.map(({ label, icon: Icon }, index) => (
          <div key={label} className="population-stage">
            {index > 0 && <span className="population-flow" aria-hidden="true" />}
            <button type="button" aria-pressed={stage === index} onClick={() => setStage(index)}>
              <Icon size={24} aria-hidden="true" />{label}
            </button>
          </div>
        ))}
      </div>
      <div className="population-method" aria-live="polite">
        <h2>{selected.heading}</h2>
        <p>{selected.detail}</p>
      </div>
    </div>
  );
}
