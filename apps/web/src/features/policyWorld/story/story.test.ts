import { describe, expect, it } from 'vitest';
import type { Lang, Outcome, WorldCitizen, WorldData } from '../types';
import { citizenArea, districtName, getCitizenDialogue, getDialogue, getQuests, neighbourhoodName, strings } from './index';

const citizen: WorldCitizen = {
  id: '1',
  displayName: 'Nadia',
  age: 41,
  district: 'Sarawak',
  traits: { householdIncome: 2400 },
  outcome: { original: 'unclear', amended: 'eligible' },
  reason: { original: null, amended: { clauseRef: '4.2', text: 'The new income limit includes this household.' } },
  change: 'newly_helped',
  journey: {
    original: { steps: [], outcome: 'unclear', benefitRm: null },
    amended: { steps: [], outcome: 'eligible', benefitRm: null },
  },
};

const world: WorldData = {
  projectId: 'test',
  policyTitle: 'Test policy',
  hasAmendment: true,
  districts: ['Sarawak', 'Sabah'],
  citizens: [citizen],
  totals: {
    original: { eligible: 0, blocked: 0, unclear: 1, notCovered: 0 },
    amended: { eligible: 1, blocked: 0, unclear: 0, notCovered: 0 },
  },
};

describe('dialogue', () => {
  it('keeps formal Bahasa Malaysia narration separate from the active source reason', () => {
    expect(getDialogue(citizen, 'amended', 'ms')).toMatchInlineSnapshot(`
      [
        {
          "speaker": "Nadia",
          "text": "Saya berumur 41 tahun dan pendapatan isi rumah saya ialah RM2,400 sebulan.",
        },
        {
          "speaker": "Nadia",
          "text": "Saya belum tahu sama ada saya layak menerima bantuan di bawah dasar asal.",
        },
        {
          "speaker": "Fasal 4.2",
          "text": "The new income limit includes this household.",
        },
      ]
    `);
  });

  it('keeps unclear outcomes honest and handles a null reason, age and unknown income', () => {
    const unknown = { ...citizen, age: null, traits: { householdIncome: 'unknown' } };
    const lines = getDialogue(unknown, 'original', 'en');
    expect(lines).toHaveLength(2);
    expect(lines[1]?.text).toContain('under the amended policy');
    expect(getCitizenDialogue(unknown, 'original', 'en')).not.toHaveProperty('reason');
    expect(getDialogue(unknown, 'original', 'en')).toEqual(lines);
  });

  const cases = [
    ['newly_helped', 'unclear', 'eligible'],
    ['newly_blocked', 'eligible', 'blocked'],
    ['same_helped', 'eligible', 'eligible'],
    ['same_blocked', 'blocked', 'blocked'],
    ['changed_other', 'not_covered', 'unclear'],
  ] as const satisfies readonly (readonly [WorldCitizen['change'], Outcome, Outcome])[];

  it.each(cases)('produces short bilingual lines for %s', (change, original, amended) => {
    const record = { ...citizen, change, outcome: { original, amended } };
    for (const lang of ['en', 'ms'] as const) {
      const dialogue = getCitizenDialogue(record, 'amended', lang);
      expect(Boolean(dialogue.otherVersion)).toBe(original !== amended);
      expect(dialogue.lines).toHaveLength(0);
      expect(getDialogue(record, 'amended', lang)).toHaveLength(original === amended ? 2 : 3);
    }
  });

  it('explains the under-18 married household as a simulation case in both languages', () => {
    const record = { ...citizen, displayName: 'Nadia Hassan', age: 16, traits: { householdType: 'married' } };
    expect(getCitizenDialogue(record, 'original', 'en').lines).toEqual([
      { speaker: 'Nadia', text: 'This simulation tests a married household with a resident under 18.' },
    ]);
    expect(getCitizenDialogue(record, 'original', 'ms').lines[0]?.text).toContain('berumur di bawah 18 tahun');
  });

  it('preserves arbitrary source text verbatim as a separate line and tolerates no clause', () => {
    const raw = '<b>Source reason</b> & “quotes”';
    const record = { ...citizen, reason: { ...citizen.reason, amended: { text: raw, clauseRef: null } } };
    expect(getDialogue(record, 'amended', 'en').at(-1)).toEqual({ speaker: 'Why', text: raw });
    expect(getCitizenDialogue(record, 'amended', 'en').reason).toBe(raw);
    expect(getCitizenDialogue(record, 'amended', 'en').lines.every(({ text }) => !text.includes(raw))).toBe(true);
  });
});

describe('quests', () => {
  it('caps totals while letting any qualifying resident advance the quest', () => {
    const citizens: WorldCitizen[] = [
      ...Array.from({ length: 4 }, (_, i) => ({ ...citizen, id: String(i) })),
      { ...citizen, id: '4', change: 'newly_blocked', outcome: { original: 'eligible', amended: 'blocked' } },
    ];
    const [left, amendment, office] = getQuests({ ...world, citizens }, 'en');
    expect(left).toMatchObject({ id: 'left_out', total: 3, citizenIds: ['0', '1', '2', '3'] });
    expect(amendment).toMatchObject({ id: 'amendment_hurts', total: 1, citizenIds: ['4'] });
    expect(office).toMatchObject({ id: 'visit_aid_office', total: 1, citizenIds: [] });
    expect(left?.progress(10)).toBe('3 of 3');
    expect(left?.progress(-1)).toBe('0 of 3');
    expect(left?.progress(Number.NaN)).toBe('0 of 3');
  });

  it('handles one resident, no qualifying residents, and a missing amendment', () => {
    const [left, amendment] = getQuests(world, 'ms');
    expect(left?.progress(0)).toBe('0 daripada 1');
    expect(amendment?.progress(0)).toBe('Tiada penduduk di sini yang mula terhalang selepas dasar dipinda.');

    const [none, noAmendment, office] = getQuests({ ...world, citizens: [], hasAmendment: false }, 'en');
    expect(none).toMatchObject({ total: 0, citizenIds: [] });
    expect(none?.progress(0)).toBe(none?.hint);
    expect(noAmendment).toMatchObject({ total: 0, citizenIds: [], hint: strings('en')['toggle.noAmendment'] });
    expect(office?.progress(1)).toBe('1 of 1');
  });
});

describe('districts and HUD strings', () => {
  it('localizes the Explore step and preserves the back-to-report link', () => {
    const exploreCopy = (lang: Lang) => {
      const copy = strings(lang);
      return [copy['step.label'], copy['step.description'], copy['pause.back']];
    };
    expect(exploreCopy('en')).toEqual([
      'Explore',
      'Meet residents and see how the policy affects them.',
      'Back to report',
    ]);
    expect(exploreCopy('ms')).toMatchInlineSnapshot(`
      [
        "Jelajah",
        "Temui penduduk dan lihat kesan dasar ini terhadap mereka.",
        "Kembali ke laporan",
      ]
    `);
  });

  it('names the real district, and gives every citizen a distinct neighbourhood that stays stable across order and language', () => {
    expect(districtName(world, 'Sarawak', 'en')).toBe('Sarawak');
    expect(districtName(world, 'Unknown area', 'ms')).toBe('Kawasan tidak diketahui');
    const town = { ...world, citizens: ['1', '2', '3', '4'].map((id) => ({ ...citizen, id })) };
    const areas = town.citizens.map((person) => citizenArea(town, person, 'en'));
    expect(new Set(areas).size).toBe(town.citizens.length);
    const reversed = { ...town, citizens: [...town.citizens].reverse() };
    expect(town.citizens.map((person) => citizenArea(reversed, person, 'ms'))).toEqual(areas);
    expect(areas[0]).toMatch(/^\S+ \S+, Sarawak$/);
    const names = Array.from({ length: 180 }, (_, index) => neighbourhoodName(index));
    expect(new Set(names).size).toBe(180);
    expect(neighbourhoodName(180)).toBe(`${neighbourhoodName(0)} 2`);
  });

  it.each<Lang>(['en', 'ms'])('has the same interpolation tokens in %s', (lang) => {
    const words = strings(lang);
    for (const [key, english] of Object.entries(strings('en'))) {
      const translated = words[key as keyof typeof words];
      expect(translated).toBeTruthy();
      expect(translated.match(/\{\w+\}/g)?.sort()).toEqual(english.match(/\{\w+\}/g)?.sort());
    }
  });
});

describe('the neighbour card reason', () => {
  const blockedStep = { label: 'Recipient list', kind: 'list' as const, clauseRef: '7', result: 'blocked' as const, text: 'Not on the recipient list, and clause 7 allows no appeal' };
  const blocked: WorldCitizen = {
    ...citizen,
    outcome: { original: 'blocked', amended: 'blocked' },
    reason: { original: { clauseRef: '4', text: 'Household type "married" is one of those listed in clause 4' }, amended: null },
    journey: {
      original: { steps: [{ label: 'Who is covered: Household', kind: 'category', clauseRef: '4', result: 'pass', text: 'x' }, blockedStep], outcome: 'blocked', benefitRm: 0 },
      amended: { steps: [blockedStep], outcome: 'blocked', benefitRm: 0 },
    },
  };

  it('cites the clause that decides the outcome, with the reason from the same step', () => {
    const dialogue = getCitizenDialogue(blocked, 'original', 'en');
    expect(dialogue.clauseRef).toBe('7');
    expect(dialogue.reason).toBe('Not on the recipient list, and clause 7 allows no appeal');
    expect(getDialogue(blocked, 'original', 'en').at(-1)).toEqual({ speaker: 'Clause 7', text: 'Not on the recipient list, and clause 7 allows no appeal' });
  });

  it("keeps the builder's reason for a sure claim", () => {
    expect(getCitizenDialogue(citizen, 'amended', 'en')).toMatchObject({ clauseRef: '4.2', reason: 'The new income limit includes this household.' });
  });
});
