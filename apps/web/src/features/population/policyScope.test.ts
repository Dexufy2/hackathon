import { describe, expect, it } from 'vitest';
import type { PolicyModel } from '@civic/core';
import { detectPolicyScope, outsideScope, recommendedPlaces } from './policyScope';

/** A policy model made of the given clause texts (and optional reading summaries), with no rules. */
function model(clauses: { text: string; summary?: string; heading?: string }[], rules: PolicyModel['rules'] = []): PolicyModel {
  return {
    family: 'household_cash_aid',
    clauses: clauses.map(({ text, heading }, index) => ({ id: String(index + 1), text, page: 1, heading })),
    readings: clauses.flatMap(({ summary }, index) =>
      summary ? [{ clauseId: String(index + 1), status: 'rule' as const, plainSummary: summary, quotes: [], ruleIds: [] }] : [],
    ),
    rules,
    questions: [],
  };
}

describe('detectPolicyScope', () => {
  it('finds a single state, and shows the sentence that says who lives there first', () => {
    const scope = detectPolicyScope(model([
      { text: 'Financial aid from the Sarawak Government to help households buy food.' },
      { text: '2. Recipients must be Sarawakian, hold a K identification card and live in Sarawak.', summary: 'Recipients live in Sarawak.' },
    ]));
    expect(scope).toEqual({
      kind: 'regional',
      places: ['SWK'],
      evidence: [{ clauseId: '2', excerpt: 'Recipients must be Sarawakian, hold a K identification card and live in Sarawak.' }],
    });
  });

  it('reads Peninsular and East Malaysia as their places, in English or Malay', () => {
    expect(detectPolicyScope(model([{ text: 'Open to households in Peninsular Malaysia.' }]))).toMatchObject({ kind: 'regional', places: expect.arrayContaining(['JHR', 'KUL', 'PJY', 'PLS']) });
    expect((detectPolicyScope(model([{ text: 'Untuk isi rumah di Semenanjung Malaysia sahaja.' }])) as { places: string[] }).places).toHaveLength(13);
    expect(detectPolicyScope(model([{ text: 'Applies to residents of East Malaysia.' }]))).toMatchObject({ kind: 'regional', places: ['SBH', 'SWK', 'LBN'] });
  });

  it('adds up several named places, and leaves out those named after "except"', () => {
    expect(detectPolicyScope(model([{ text: 'Residents of Kedah, Perlis and Penang may apply.' }]))).toMatchObject({ places: ['KDH', 'PNG', 'PLS'] });
    const scope = detectPolicyScope(model([{ text: 'Available nationwide except in Sabah and Labuan.' }]));
    expect(scope?.kind).toBe('regional');
    expect((scope as { places: string[] }).places).toHaveLength(14);
    expect((scope as { places: string[] }).places).not.toContain('SBH');
    expect((scope as { places: string[] }).places).not.toContain('LBN');
  });

  it('calls a nationwide policy national, even when it also names a state, and invents no restriction', () => {
    expect(detectPolicyScope(model([{ text: 'This aid is offered nationwide, including in Sabah and Sarawak.' }]))?.kind).toBe('national');
    expect(detectPolicyScope(model([{ text: 'Bantuan ini dibuka kepada rakyat di seluruh negara.' }]))?.kind).toBe('national');
  });

  it('finds nothing when no place is named, and never mistakes the Malay word "perak" (silver) for Perak', () => {
    expect(detectPolicyScope(model([{ text: 'Households earning RM5,000 or less get RM1,100.' }]))).toBeNull();
    expect(detectPolicyScope(model([{ text: 'Penerima pingat perak layak memohon.' }]))).toBeNull();
    expect(detectPolicyScope(null)).toBeNull();
    expect(detectPolicyScope({ family: 'household_cash_aid' } as PolicyModel)).toBeNull();
  });

  it('never ends an excerpt with a doubled full stop', () => {
    const scope = detectPolicyScope(model([{ text: 'Recipients live in Sabah.', summary: 'Sabah residents only.' }]));
    expect(scope?.evidence[0]?.excerpt).toBe('Recipients live in Sabah.');
  });
});

describe('detectPolicyScope with a rule required for everyone, and exclusions named before the phrase', () => {
  const peninsula = ['JHR', 'KDH', 'KTN', 'MLK', 'NSN', 'PHG', 'PRK', 'PLS', 'PNG', 'SGR', 'TRG', 'KUL', 'PJY'] as const;
  /** An eligibility rule for everyone that limits the state to the given states. */
  const stateRule = (values: readonly string[], requiredForAll = true) => ({
    id: 'R2', clauseId: '2', quote: 'q', source: 'document' as const, kind: 'eligibility' as const, category: 'Everyone covered',
    conditions: [{ field: 'state' as const, op: 'in' as const, values: [...values] }], requiredForAll,
  }) as unknown as PolicyModel['rules'][number];

  it('uses the states of a requiredForAll state condition as the scope, over the text scan', () => {
    const scope = detectPolicyScope(model([{ text: 'Sabah, Sarawak and the Federal Territory of Labuan are excluded. Open nationwide.' }], [stateRule(peninsula)]));
    expect(scope).toMatchObject({ kind: 'regional' });
    expect([...(scope as { places: string[] }).places].sort()).toEqual([...peninsula].sort());
  });

  it('ignores a state condition that is not required for everyone', () => {
    expect(detectPolicyScope(model([{ text: 'Open nationwide.' }], [stateRule(['SWK'], false)]))?.kind).toBe('national');
  });

  it('treats places followed by an exclusion phrase as excluded', () => {
    for (const phrase of ['are excluded', 'are not eligible', 'do not qualify']) {
      const scope = detectPolicyScope(model([{ text: `Open to all states. Sabah, Sarawak and the Federal Territory of Labuan ${phrase}.` }]));
      const places = (scope as { places: string[] }).places;
      expect(places, phrase).toHaveLength(13);
      expect(places).not.toContain('SBH');
      expect(places).not.toContain('LBN');
    }
  });

  it('still reads a place named in a sentence that has no exclusion phrase as included', () => {
    expect(detectPolicyScope(model([{ text: 'Residents of Kedah qualify. Perlis residents are eligible.' }]))).toMatchObject({ places: ['KDH', 'PLS'] });
  });
});

describe('outsideScope', () => {
  it('lists chosen places a regional scope leaves out, and none for a national or unknown scope', () => {
    expect(outsideScope(['SWK', 'SGR', 'SBH'], { kind: 'regional', places: ['SWK'], evidence: [] })).toEqual(['SGR', 'SBH']);
    expect(outsideScope(['SGR'], { kind: 'national', evidence: [] })).toEqual([]);
    expect(outsideScope(['SGR'], null)).toEqual([]);
  });

  it('recommends a regional scope\'s places, or all 16 for a nationwide one', () => {
    expect(recommendedPlaces({ kind: 'regional', places: ['SWK'], evidence: [] })).toEqual(['SWK']);
    expect(recommendedPlaces({ kind: 'national', evidence: [] })).toHaveLength(16);
  });
});
