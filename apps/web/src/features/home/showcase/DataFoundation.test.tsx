import { useRef, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { DataPackSchema } from '@civic/core';
import raw from '../../../../../api/data/datapack-my.json';
import { DomainDetail, DomainList, FoundationHeader, type MethodNote } from './DataFoundation';
import { HouseholdInspector } from './HouseholdInspector';
import { DOMAINS, buildShowcasePopulation, type DomainKey } from './populationShowcaseModel';

const population = buildShowcasePopulation(DataPackSchema.parse(raw));

function Domains({ note = null }: { note?: MethodNote | null }) {
  const [selected, setSelected] = useState<DomainKey>('income');
  const [preview, setPreview] = useState<DomainKey | null>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const shown = preview ?? selected;
  return (
    <>
      <FoundationHeader />
      <DomainList selected={selected} shown={shown} onSelect={setSelected} onPreview={setPreview} tabs={tabs} />
      <DomainDetail domain={DOMAINS.find((domain) => domain.key === shown)!} population={population} note={note} />
    </>
  );
}

describe('DataFoundation', () => {
  it('counts the real datasets and lays the ten domains out as two columns of five', () => {
    render(<Domains />);
    expect(screen.getByRole('heading', { name: /13 Official datasets/ })).toBeInTheDocument();
    const tabs = within(screen.getByRole('tablist', { name: 'Data domains' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent?.split(',')[0])).toEqual([
      'Income', 'Poverty', 'Population', 'Employment', 'Digital access',
      'Education', 'Healthcare', 'Inflation', 'Economy', 'Households',
    ]);
    // The dots are explained in words too: Households is sampled into every profile, Education only describes the state.
    expect(tabs[9]).toHaveAccessibleName(/sampled into every profile/);
    expect(tabs[5]).toHaveAccessibleName(/state context/);
  });

  it('moves down a column with the up and down keys and across with left and right', () => {
    render(<Domains />);
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab');
    expect(tabs.filter((tab) => tab.tabIndex === 0)).toEqual([tabs[0]]);

    fireEvent.keyDown(tabs[0]!, { key: 'ArrowDown' });
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveFocus();
    fireEvent.keyDown(tabs[1]!, { key: 'ArrowRight' });
    expect(tabs[6]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[6]).toHaveFocus();
    fireEvent.keyDown(tabs[6]!, { key: 'ArrowLeft' });
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tabs[1]!, { key: 'End' });
    expect(tabs[9]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tabs[9]!, { key: 'ArrowDown' });
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName(/Income/);
  });

  it('shows each domain’s real datasets and years, and previews on hover without selecting', () => {
    render(<Domains />);
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveTextContent('hies_state_percentile');
    expect(panel).toHaveTextContent('(2024)');
    fireEvent.mouseEnter(screen.getByRole('tab', { name: /^Poverty/ }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('hh_poverty_state');
    expect(screen.getByRole('tabpanel')).toHaveTextContent(`${population.totals.poverty} profiles in poverty`);
    expect(screen.getByRole('tab', { name: /^Income/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.mouseLeave(screen.getByRole('tablist'));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('hies_state');
  });

  it('shows a method note in place of the domain while one is pointed at', () => {
    render(<Domains note={{ title: 'Weighting · inner ring', figure: '≈910 households each', body: 'Households ÷ profiles.', source: 'hh_profile_state' }} />);
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Weighting · inner ring');
    expect(screen.getByRole('tabpanel')).not.toHaveTextContent('hies_state_percentile');
  });
});

describe('HouseholdInspector', () => {
  it('names the reference’s four fields, says the profile is modelled, and that household size is not', () => {
    const index = population.representatives[4]!;
    render(<HouseholdInspector population={population} index={index} />);
    const inspector = screen.getByRole('region', { name: 'Synthetic household inspector' });
    expect(within(inspector).getAllByRole('term').map((term) => term.textContent)).toEqual(['State', 'Household income', 'Age', 'Household size']);
    expect(inspector).toHaveTextContent('Johor');
    expect(inspector).toHaveTextContent(/RM [\d,]+ a month/);
    expect(inspector).toHaveTextContent('not a real household');
    expect(inspector).toHaveTextContent(/Not modelled\. The model has no household size/);
    expect(inspector).toHaveTextContent(/CZ-\d{4}/);
  });
});
