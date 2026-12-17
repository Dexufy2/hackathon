import { describe, expect, it } from 'vitest';
import type { Citizen, PolicyModel } from '@civic/core';
import { CITIZEN_CAP, UNKNOWN_DISTRICT, buildWorldData, capCitizens, changeOf, pickVersions } from './buildWorldData';
import { sideEffectProject, unamendedProject, version } from './worldTestProjects';
import type { Change, Outcome } from '../types';

/** Finds one person of a built world by id. */
function person(world: ReturnType<typeof buildWorldData>, id: string) {
  const found = world.citizens.find((citizen) => citizen.id === id);
  if (!found) throw new Error(`No citizen ${id}`);
  return found;
}

/** Copies the seven fixture households until there are `count`, each with its own id. */
function manyCitizens(count: number): Citizen[] {
  const base = sideEffectProject().suite;
  return Array.from({ length: count }, (_, index) => ({ ...base[index % base.length]!, id: `C-${String(index).padStart(4, '0')}` }));
}

describe('changeOf', () => {
  const cases: [Outcome, Outcome, Change][] = [
    ['eligible', 'eligible', 'same_helped'],
    ['blocked', 'eligible', 'newly_helped'],
    ['unclear', 'eligible', 'newly_helped'],
    ['not_covered', 'eligible', 'newly_helped'],
    ['eligible', 'blocked', 'newly_blocked'],
    ['eligible', 'not_covered', 'newly_blocked'],
    ['eligible', 'unclear', 'changed_other'],
    ['blocked', 'blocked', 'same_blocked'],
    ['not_covered', 'not_covered', 'same_blocked'],
    ['unclear', 'unclear', 'same_blocked'],
    ['blocked', 'not_covered', 'changed_other'],
    ['unclear', 'blocked', 'changed_other'],
  ];
  it.each(cases)('%s then %s is %s', (original, amended, change) => {
    expect(changeOf(original, amended)).toBe(change);
  });
});

describe('pickVersions', () => {
  it('takes the first tested version as original and the latest confirmed one as amended', () => {
    const source = { ...sideEffectProject(), versions: [version(1, ['app']), version(2, ['app']), version(3, ['counter']), version(4, ['app'], false)], runs: [{ version: 2 }, { version: 3 }] };
    const picked = pickVersions(source);
    expect(picked?.original.number).toBe(2);
    expect(picked?.amended?.number).toBe(3);
  });

  it('falls back to the first confirmed version when no run is saved, and gives null when none is confirmed', () => {
    expect(pickVersions({ ...sideEffectProject(), runs: [] })?.original.number).toBe(1);
    expect(pickVersions({ ...sideEffectProject(), versions: [version(1, ['app'], false)] })).toBeNull();
  });

  it('finds the latest confirmed version even when saved versions arrive out of order', () => {
    const source = { ...sideEffectProject(), versions: [version(3, ['counter']), version(1, ['app']), version(2, ['app'])] };
    expect(pickVersions(source)?.amended?.number).toBe(3);
  });
});

describe('buildWorldData', () => {
  it('walks every citizen through both versions and names what changed', () => {
    const world = buildWorldData(sideEffectProject());
    expect(world).toMatchObject({ projectId: 'p-side-effect', policyTitle: 'Counter-only acknowledgement (test policy)', hasAmendment: true });
    expect(world.citizens.map((citizen) => [citizen.id, citizen.outcome.original, citizen.outcome.amended, citizen.change])).toEqual([
      ['H1', 'eligible', 'eligible', 'same_helped'],
      ['H2', 'blocked', 'eligible', 'newly_helped'],
      ['H3', 'blocked', 'blocked', 'same_blocked'],
      ['H4', 'unclear', 'blocked', 'changed_other'],
      ['H5', 'not_covered', 'not_covered', 'same_blocked'],
      ['H6', 'not_covered', 'not_covered', 'same_blocked'],
      ['H7', 'eligible', 'blocked', 'newly_blocked'],
    ]);
  });

  it('tells a changed outcome by the same clause on both sides', () => {
    const world = buildWorldData(sideEffectProject());
    expect(person(world, 'H2').reason).toEqual({
      original: { clauseRef: '10', text: "Can't use the app and clause 10 allows no other way to acknowledge" },
      amended: { clauseRef: '10', text: 'Can acknowledge at a counter, as clause 10 allows' },
    });
    expect(person(world, 'H7').reason).toEqual({
      original: { clauseRef: '10', text: 'Can acknowledge in the app, as clause 10 allows' },
      amended: { clauseRef: '10', text: "Can't reach a counter and clause 10 allows no other way to acknowledge" },
    });
    expect(person(world, 'H5').reason.original).toEqual({ clauseRef: '4', text: 'Household income RM4,670 is not under the RM4,670 limit in clause 4' });
    expect(person(world, 'H4').reason.original?.text).toBe("Whether they can use the app is not known, so clause 10 can't be checked");
  });

  it('gives each person their whole journey under both versions, with the aid they receive', () => {
    const world = buildWorldData(sideEffectProject());
    const h7 = person(world, 'H7').journey!;
    expect(h7.original).toEqual({
      outcome: 'eligible', benefitRm: 1100,
      steps: [
        { label: expect.any(String), clauseRef: '4', result: 'pass', text: 'Household income RM4,000 is under the RM4,670 limit in clause 4', kind: 'category' },
        { label: expect.any(String), clauseRef: '10', result: 'pass', text: 'Can acknowledge in the app, as clause 10 allows', kind: 'step' },
      ],
    });
    expect(h7.amended).toMatchObject({ outcome: 'blocked', benefitRm: 0 });
    expect(h7.amended.steps.at(-1)).toMatchObject({ clauseRef: '10', result: 'blocked' });
    expect(person(world, 'H2').journey).toMatchObject({ original: { benefitRm: 0 }, amended: { outcome: 'eligible', benefitRm: 1100 } });
    expect(person(world, 'H5').journey?.original).toMatchObject({ outcome: 'not_covered', benefitRm: 0, steps: [{ clauseRef: '4', result: 'blocked' }] });
  });

  it('with no amendment, gives the same journey on both sides', () => {
    for (const citizen of buildWorldData(unamendedProject()).citizens) expect(citizen.journey?.amended).toEqual(citizen.journey?.original);
  });

  it('counts outcomes for each version', () => {
    expect(buildWorldData(sideEffectProject()).totals).toEqual({
      original: { eligible: 2, blocked: 2, unclear: 1, notCovered: 2 },
      amended: { eligible: 2, blocked: 3, unclear: 0, notCovered: 2 },
    });
  });

  it('gives each person a home district, traits from their facts, and an age or null', () => {
    const source = sideEffectProject();
    source.suite[0]!.facts = source.suite[0]!.facts.filter((fact) => fact.key !== 'state').concat({ key: 'age', value: 67, source: 'assumed' });
    const world = buildWorldData(source);
    expect(person(world, 'H1')).toMatchObject({ district: UNKNOWN_DISTRICT, age: 67 });
    expect(person(world, 'H2')).toMatchObject({ district: 'Sarawak', age: null });
    expect(person(world, 'H2').traits).toMatchObject({
      state: 'SWK', stateName: 'Sarawak', householdIncome: 3900, appAccess: 'not_usable', counterReachable: true, incomeBand: 'below',
    });
    expect(['female', 'male']).toContain(person(world, 'H2').traits.gender);
    expect(world.districts).toEqual(['Sarawak', UNKNOWN_DISTRICT]);
  });

  it('retains source area and stratum without assuming that equal names mean the same place', () => {
    const source = unamendedProject();
    const facts = [{ key: 'area', value: 'Central', source: 'data' }, { key: 'stratum', value: 'Rural', source: 'data' }] as unknown as Citizen['facts'];
    source.suite[0]!.facts.push(...facts);
    source.suite[1]!.facts = source.suite[1]!.facts.map((fact) => fact.key === 'state' ? { ...fact, value: 'SGR' } : fact);
    source.suite[1]!.facts.push(...facts);
    const world = buildWorldData(source);
    expect(person(world, 'H1').district).toBe('Central · Sarawak · Rural');
    expect(person(world, 'H2').district).toBe('Central · Selangor · Rural');
  });

  it.each([
    ['income of RM4,670 or below', null],
    ['receives RM300 to RM600 per household', null],
    ['receives RM300 or RM600 depending on household size', null],
    ['receives RM100 per child', null],
    ['receives RM1,100 annually, paid RM1,100 in a lump sum', 1100],
    ['receives RM600. The same person may receive RM200 for a separate benefit.', null],
  ])('uses a scalar benefit only when %s supplies one', (text, expected) => {
    const source = unamendedProject();
    const model: PolicyModel = source.versions[0]!.model;
    model.clauses = model.clauses.map((clause) => clause.id === '4' ? { ...clause, text } : clause);
    expect(person(buildWorldData(source), 'H1').journey.original.benefitRm).toBe(expected);
  });

  it('does not inherit an award from a different household tier in the same clause', () => {
    const source = unamendedProject();
    const model = source.versions[0]!.model;
    const low = 'Income up to RM2,500 receives RM500.';
    const high = 'Income over RM2,500 and up to RM5,000 qualifies.';
    model.clauses = model.clauses.map((clause) => clause.id === '4' ? { ...clause, text: `${low} ${high}` } : clause);
    model.rules = model.rules.flatMap<PolicyModel['rules'][number]>((rule) => rule.kind !== 'eligibility' ? [rule] : [
      { ...rule, category: 'Category 1 Household – low income', quote: low, conditions: [{ field: 'householdIncome', op: '<=', value: 2500 }] },
      { ...rule, id: 'tier-2', category: 'Category 2 Household – higher income', quote: high, conditions: [{ field: 'householdIncome', op: '>', value: 2500 }] },
    ]);
    expect(person(buildWorldData(source), 'H1').journey.original).toMatchObject({ outcome: 'eligible', benefitRm: null });
  });

  it('gives every person a distinct name that does not depend on the build', () => {
    const first = buildWorldData(sideEffectProject());
    const second = buildWorldData(sideEffectProject());
    expect(second).toEqual(first);
    const names = first.citizens.map((citizen) => citizen.displayName);
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((name) => name.trim().length > 0)).toBe(true);
  });

  it('with no amendment, keeps the toggle off and both sides the same', () => {
    const world = buildWorldData(unamendedProject());
    expect(world.hasAmendment).toBe(false);
    expect(world.citizens).toHaveLength(7);
    for (const citizen of world.citizens) {
      expect(citizen.outcome.amended).toBe(citizen.outcome.original);
      expect(citizen.reason.amended).toEqual(citizen.reason.original);
      expect(['same_helped', 'same_blocked']).toContain(citizen.change);
    }
    expect(world.totals.amended).toEqual(world.totals.original);
  });

  it('ignores an amendment that is not confirmed yet', () => {
    const source = { ...unamendedProject(), versions: [version(1, ['app']), version(2, ['counter'], false)] };
    expect(buildWorldData(source).hasAmendment).toBe(false);
  });

  it('builds an empty world when nothing was tested or confirmed', () => {
    const world = buildWorldData({ ...sideEffectProject(), versions: [], runs: [] });
    expect(world).toEqual({
      projectId: 'p-side-effect', policyTitle: 'Counter-only acknowledgement (test policy)', hasAmendment: false, citizens: [], districts: [],
      totals: { original: { eligible: 0, blocked: 0, unclear: 0, notCovered: 0 }, amended: { eligible: 0, blocked: 0, unclear: 0, notCovered: 0 } },
    });
  });

  it(`shows at most ${CITIZEN_CAP} people, always keeping the newly helped and newly blocked, and counts everyone`, () => {
    const suite = manyCitizens(700);
    const world = buildWorldData({ ...sideEffectProject(), suite });
    const all = buildWorldData({ ...sideEffectProject(), suite: suite.slice(0, 7) });
    expect(world.citizens).toHaveLength(CITIZEN_CAP);
    const changed = (ids: string[]) => ids.filter((id) => ['1', '6'].includes(String(Number(id.slice(2)) % 7)));
    const shownIds = world.citizens.map((citizen) => citizen.id);
    expect(changed(shownIds)).toEqual(changed(suite.map((citizen) => citizen.id)));
    expect(shownIds).toEqual([...shownIds].sort());
    expect(new Set(world.citizens.map((citizen) => citizen.displayName)).size).toBe(CITIZEN_CAP);
    expect(world.totals.original.eligible).toBe(100 * all.totals.original.eligible);
  });
});

describe('capCitizens', () => {
  it('keeps everyone under the cap', () => {
    const people = [{ change: 'same_helped' as Change }, { change: 'same_blocked' as Change }];
    expect(capCitizens(people, 5)).toBe(people);
  });

  it('keeps every newly changed person even when they alone pass the cap', () => {
    const people = Array.from({ length: 10 }, (_, index) => ({ index, change: (index < 6 ? 'newly_blocked' : 'same_helped') as Change }));
    expect(capCitizens(people, 4).map((p) => p.index)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('spreads the rest evenly across the suite', () => {
    const people = Array.from({ length: 10 }, (_, index) => ({ index, change: 'same_blocked' as Change }));
    expect(capCitizens(people, 5).map((p) => p.index)).toEqual([0, 2, 4, 6, 8]);
  });

  it('keeps a geographically distinct citizen even when the suite is sorted by state', () => {
    const same = { change: 'same_helped' as Change, district: 'Johor' };
    const other = { ...same, district: 'Sabah' };
    const people = [...Array.from({ length: 12 }, () => ({ ...same })), other];
    expect(capCitizens(people, 3)).toContain(other);
    expect(capCitizens(people, 3)).toHaveLength(3);
  });
});
