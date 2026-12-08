import type { HouseholdType } from '@civic/core';
import { householdTypeWords, stateNames } from '@constants/copy';
import { delay } from './populationEntrance';
import { HOUSEHOLD, TRAIT, profileId, sliceOf, type ShowcasePopulation } from './populationShowcaseModel';

// One synthetic profile up close, read back from the drawn population: its state, household income, age and household
// size, as the reference names them. The profile is named by its generator id, never a person's name: it is modelled,
// not a real household. The model has no household size. The inspector says so, and names what the model has instead:
// a household type and eligible children, both of which the generator tags as assumed.

const number = (value: number) => value.toLocaleString('en-MY', { maximumFractionDigits: 0 });

function Item({ label, children, note }: { label: string; children: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.6875rem] leading-[0.8125rem] text-rail-soft">{label}</dt>
      <dd className="truncate text-meta font-semibold text-white" title={note ?? children}>
        {children}
        {note && <span className="sr-only">. {note}</span>}
      </dd>
    </div>
  );
}

export function HouseholdInspector({ population, index }: { population: ShowcasePopulation; index: number }) {
  const slice = sliceOf(population, index);
  const traits = population.traits[index]!;
  const place = stateNames[slice.code];
  const household: HouseholdType = HOUSEHOLD[population.household[index]!]!;
  const children = population.children[index]!;
  const weight = number(Math.round(slice.households / slice.sample));
  const assumedSize = `The model has no household size. It assumes a household type, ${householdTypeWords[household].toLowerCase()}, and ${children} eligible ${children === 1 ? 'child' : 'children'}.`;

  return (
    <section
      aria-labelledby="pe-inspector"
      className="pe-rise w-full shrink-0 rounded-tag border border-white/20 bg-white/[0.06] px-[clamp(0.75rem,1.2vw,1rem)] py-[clamp(0.4375rem,1.1vh,0.75rem)] text-left"
      style={delay(1700)}
    >
      <h4 id="pe-inspector" className="text-[0.6875rem] leading-4 font-semibold tracking-[0.12em] text-rail-soft uppercase">
        Synthetic household inspector
      </h4>
      <dl className="mt-[clamp(0.25rem,0.6vh,0.5rem)] grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-x-3 gap-y-[clamp(0.25rem,0.6vh,0.5rem)]">
        <Item label="State">{place}</Item>
        <Item label="Household income" note={`Monthly, drawn in ${place}’s income percentile ${population.percentile[index]}`}>{`RM ${number(population.income[index]!)} a month`}</Item>
        <Item label="Age">{`${population.age[index]}, ${traits & TRAIT.female ? 'female' : 'male'}`}</Item>
        <Item label="Household size" note={assumedSize}>Not modelled</Item>
      </dl>
      <p className="mt-[clamp(0.25rem,0.6vh,0.5rem)] truncate text-[0.6875rem] leading-4 text-rail-soft" title={`Household weight: ${profileId(index)} stands for about ${weight} households in ${place}`}>
        <span className="font-num text-white">{profileId(index)}</span> · modelled, not a real household
        <span className="sr-only">. It stands for about {weight} households in {place}.</span>
      </p>
    </section>
  );
}
