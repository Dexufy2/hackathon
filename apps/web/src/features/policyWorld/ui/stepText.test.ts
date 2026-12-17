import { describe, expect, it } from 'vitest';
import { skasWorldData } from '../data/skasWorldFixture';
import { isAppealStep, plainStepReason, presentStep, stepLabel, stepReason } from './stepText';

// The engine's English templates rewritten in Bahasa Malaysia word for word, with the policy's own words kept.

describe('stepLabel', () => {
  it.each([
    ['Who is covered: Category 1 Household – married', 'Siapa yang diliputi: Category 1 Household – married'],
    ['Recipient list', 'Senarai penerima'],
    ['Assumed to qualify', 'Dianggap layak'],
    ['How to activate S Pay Global account', 'Cara untuk activate S Pay Global account'],
    ['Deadline to acknowledge', 'Tarikh akhir untuk acknowledge'],
    ['Deadline for verification', 'Tarikh akhir untuk verification'],
    ['Verification', 'Verification'],
  ])('reads %j as %j', (label, words) => {
    expect(stepLabel(label, 'ms')).toBe(words);
    expect(stepLabel(label, 'en')).toBe(label);
  });
});

describe('stepReason', () => {
  it.each([
    ['Citizenship "Malaysian citizen" is one of those listed and their state "Sarawak" is one of those listed in clause 2',
      'Kewarganegaraan warganegara Malaysia ada dalam senarai yang dinyatakan dan negeri mereka Sarawak ada dalam senarai yang dinyatakan dalam fasal 2'],
    ['Household income RM9,000 is not under the RM4,670 limit in clause 4', 'Pendapatan isi rumah RM9,000 tidak di bawah had RM4,670 dalam fasal 4'],
    ['Age 17 is under the 21 minimum in clause 5', 'Umur 17 di bawah minimum 21 dalam fasal 5'],
    ['Clause 4 sets no limits for this group', 'Fasal 4 tidak menetapkan sebarang had untuk kumpulan ini'],
    ['Household income is not known, so clause 4 can\'t be checked', 'Pendapatan isi rumah tidak diketahui, jadi fasal 4 tidak dapat disemak'],
    ["The app can't check: Disability (OKU) status, Occupation", 'Aplikasi tidak dapat menyemak: status OKU, pekerjaan'],
    ['On the recipient list that clause 3 relies on', 'Ada dalam senarai penerima yang digunakan oleh fasal 3'],
    ['Not on the recipient list, but clause 2 allows an appeal', 'Tiada dalam senarai penerima, tetapi fasal 2 membenarkan rayuan'],
    ['Not on the recipient list, and clause 7 allows no appeal', 'Tiada dalam senarai penerima, dan fasal 7 tidak membenarkan rayuan'],
    ['Can acknowledge in the app, as clause 10 allows', 'Boleh mengesahkan kelayakan melalui aplikasi, seperti yang dibenarkan oleh fasal 10'],
    ['Can complete verification, as clause 9 allows', 'Boleh melengkapkan pengesahan, seperti yang dibenarkan oleh fasal 9'],
    ["Can't use the app or reach a counter and clause 10 allows no other way to acknowledge",
      'Tidak dapat menggunakan aplikasi atau sampai ke kaunter dan fasal 10 tidak membenarkan cara lain untuk mengesahkan kelayakan'],
    ['Acts after the deadline to acknowledge, and clause 10 does not cover late claims',
      'Bertindak selepas tarikh akhir untuk mengesahkan kelayakan, dan fasal 10 tidak meliputi tuntutan lewat'],
  ])('reads %j', (text, words) => {
    expect(plainStepReason(text, 'ms')).toBe(words);
    expect(plainStepReason(text, 'en')).not.toMatch(/"(?:Malaysian citizen|Sarawak)"/);
  });

  it('leaves a sentence it does not know in English rather than guessing', () => {
    expect(stepReason('Some text a policy reader wrote', 'ms')).toBe('Some text a policy reader wrote');
    expect(stepReason('Owns a "boat" in clause 3', 'ms')).toBe('Owns a "boat" in clause 3');
  });

  it('rewrites every reason in the SKAS example', () => {
    const texts = new Set(skasWorldData.citizens.flatMap((citizen) =>
      (['original', 'amended'] as const).flatMap((version) => citizen.journey[version].steps.map((step) => step.text))));
    for (const text of texts) expect(stepReason(text, 'ms'), text).not.toBe(text);
  });
});

describe('appeal presentation', () => {
  const step = { label: 'Recipient list', clauseRef: '2', result: 'pass' } as const;

  it('shows the clause and the limits of a route through appeal, while preserving the underlying check', () => {
    const raw = { ...step, text: 'Not on the recipient list, but clause 2 allows an appeal' };
    expect(isAppealStep(raw)).toBe(true);
    expect(presentStep(raw, 'en')).toMatchObject({ clauseRef: '2', result: 'pass' });
    expect(presentStep(raw, 'en').text).toContain('Eligibility and payment are still to be confirmed.');
    expect(presentStep(raw, 'ms').text).toContain('Fasal 2 membenarkan rayuan');
    expect(isAppealStep({ ...raw, clauseRef: '7' })).toBe(false);
    expect(isAppealStep({ ...raw, result: 'blocked' })).toBe(false);
    expect(isAppealStep({ ...raw, text: 'On the recipient list that clause 2 relies on' })).toBe(false);
  });

  it('avoids asserting list membership when it was unknown', () => {
    const raw = { ...step, text: "Clause 2 allows an appeal, so it doesn't matter whether they are on the recipient list" };
    expect(isAppealStep(raw)).toBe(true);
    expect(presentStep(raw, 'en').text).toContain('could not confirm list membership');
  });
});
