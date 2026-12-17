import { describe, expect, it } from 'vitest';
import { skasWorldData } from '../data/skasWorldFixture';
import { displayResult, isAppealStep, plainStepReason, presentStep, stepLabel, stepReason } from './stepText';

// The engine's English templates as short plain sentences in English and Bahasa Malaysia. The policy's own words
// (a category name, a step the app has no word for) stay as written and are quoted in BM.

describe('stepLabel', () => {
  it.each([
    ['Who is covered: Category 1 Household – married', 'Siapa yang diliputi: “Category 1 Household – married”'],
    ['Recipient list', 'Senarai penerima'],
    ['Assumed to qualify', 'Dianggap layak'],
    ['How to activate S Pay Global account', 'Cara untuk mengaktifkan akaun S Pay Global'],
    ['How to acknowledge eligibility', 'Cara untuk mengesahkan kelayakan'],
    ['How to install S Pay Global app', 'Cara untuk memasang aplikasi S Pay Global'],
    ['How to submit the claim form', 'Cara untuk menghantar “the claim form”'],
    ['Deadline to acknowledge', 'Tarikh akhir untuk mengesahkan kelayakan'],
    ['Deadline for verification', 'Tarikh akhir untuk melengkapkan pengesahan'],
    ['Verification', 'Pengesahan'],
    ['Apply for aid', 'Memohon bantuan'],
    ['Collect the voucher', '“Collect the voucher”'],
  ])('reads %j as %j', (label, words) => {
    expect(stepLabel(label, 'ms')).toBe(words);
    expect(stepLabel(label, 'en')).toBe(label);
  });

  it('leaves no English game word in any SKAS label', () => {
    const labels = new Set(skasWorldData.citizens.flatMap((citizen) =>
      (['original', 'amended'] as const).flatMap((version) => citizen.journey[version].steps.map((step) => step.label))));
    for (const label of labels) {
      expect(stepLabel(label, 'ms').replace(/“[^”]*”/g, ''), label).not.toMatch(/\b(?:How to|Deadline|acknowledge|activate|install|Who is covered)\b/);
    }
  });
});

describe('plainStepReason', () => {
  it.each([
    ['Citizenship "Malaysian citizen" is one of those listed and their state "Sarawak" is one of those listed in clause 2',
      'Under clause 2, they meet the citizenship rule (Malaysian citizen). Sarawak is one of the states covered.',
      'Di bawah fasal 2, kewarganegaraan warganegara Malaysia diliputi. Negeri mereka Sarawak diliputi.'],
    ['Household type "married" is one of those listed and household income RM4,230 is within the RM5,000 limit in clause 4',
      'Under clause 4, their household type, married, is covered. Their household income of RM4,230 a month is within the RM5,000 limit.',
      'Di bawah fasal 4, jenis isi rumah berkahwin diliputi. Pendapatan isi rumah RM4,230 sebulan dalam had RM5,000.'],
    ['Household income RM5,000 is within the RM5,000 limit in clause 4',
      'Under clause 4, their household income is RM5,000 a month, exactly at the limit.',
      'Di bawah fasal 4, pendapatan isi rumah RM5,000 sebulan, tepat pada had.'],
    ['Household income RM9,000 is not under the RM4,670 limit in clause 4',
      'Under clause 4, their household income of RM9,000 a month is not under the RM4,670 limit.',
      'Di bawah fasal 4, pendapatan isi rumah RM9,000 sebulan tidak di bawah had RM4,670.'],
    ['Age 17 is under the 21 minimum in clause 5', 'Under clause 5, their age, 17, is under the 21 minimum.', 'Di bawah fasal 5, umur 17 di bawah minimum 21.'],
    ['Clause 4 sets no limits for this group', 'Clause 4 covers this group with no limits.', 'Fasal 4 meliputi kumpulan ini tanpa sebarang had.'],
    ["Household income is not known, so clause 4 can't be checked", "We don't know their household income, so clause 4 can't be checked.",
      'Pendapatan isi rumah tidak diketahui, jadi fasal 4 tidak dapat disemak.'],
    ["Whether they can use the app is not known, so clause 9 can't be checked", "We don't know whether they can use the app, so clause 9 can't be checked.",
      'Tidak diketahui sama ada mereka boleh menggunakan aplikasi, jadi fasal 9 tidak dapat disemak.'],
    ["The app can't check: Disability (OKU) status, Occupation", "The app can't check disability (OKU) status or occupation.",
      'Aplikasi tidak dapat menyemak status OKU atau pekerjaan.'],
    ['On the recipient list that clause 3 relies on', 'They are on the recipient list in clause 3.', 'Mereka ada dalam senarai penerima di bawah fasal 3.'],
    ['Not on the recipient list, and clause 7 allows no appeal', 'They are not on the recipient list. Clause 7 allows no appeal.',
      'Mereka tiada dalam senarai penerima. Fasal 7 tidak membenarkan rayuan.'],
    ['Can acknowledge in the app, as clause 10 allows', 'They can acknowledge in the app, as clause 10 allows.',
      'Mereka boleh mengesahkan kelayakan melalui aplikasi, seperti yang dibenarkan oleh fasal 10.'],
    ['Can activate S Pay Global account at a counter, as clause 9 allows', 'They can activate their S Pay Global account at a counter, as clause 9 allows.',
      'Mereka boleh mengaktifkan akaun S Pay Global di kaunter, seperti yang dibenarkan oleh fasal 9.'],
    ['Can complete verification, as clause 9 allows', 'They can complete verification, as clause 9 allows.',
      'Mereka boleh melengkapkan pengesahan, seperti yang dibenarkan oleh fasal 9.'],
    ["Can't use the app or reach a counter and clause 10 allows no other way to acknowledge",
      "They can't use the app or reach a counter. Clause 10 gives no other way to acknowledge.",
      'Mereka tidak dapat menggunakan aplikasi atau sampai ke kaunter. Fasal 10 tidak menyediakan cara lain untuk mengesahkan kelayakan.'],
    ['Acts in time to acknowledge before the deadline in clause 10', 'They acknowledge before the clause 10 deadline.',
      'Mereka mengesahkan kelayakan sebelum tarikh akhir fasal 10.'],
    ['Acts after the deadline to acknowledge, and clause 10 does not cover late claims',
      'They miss the deadline to acknowledge. Clause 10 does not accept late claims.',
      'Mereka terlepas tarikh akhir untuk mengesahkan kelayakan. Fasal 10 tidak menerima tuntutan lewat.'],
  ])('reads %j', (text, english, malay) => {
    expect(plainStepReason(text, 'en')).toBe(english);
    expect(plainStepReason(text, 'ms')).toBe(malay);
  });

  it('reads a merged step line by line, and two recipient lists as one sentence', () => {
    expect(plainStepReason('On the recipient list that clause 3 relies on\nOn the recipient list that clause 7 relies on', 'en'))
      .toBe('They are on the recipient lists in clauses 3 and 7.');
    expect(plainStepReason('On the recipient list that clause 3 relies on\nOn the recipient list that clause 7 relies on', 'ms'))
      .toBe('Mereka ada dalam senarai penerima di bawah fasal 3 dan 7.');
    expect(plainStepReason('Can acknowledge in the app, as clause 10 allows\nActs in time to acknowledge before the deadline in clause 10', 'en'))
      .toBe('They can acknowledge in the app, as clause 10 allows. They acknowledge before the clause 10 deadline.');
  });

  it('keeps a sentence it does not know as written, quoted in BM as the source words', () => {
    expect(plainStepReason('Some text a policy reader wrote', 'en')).toBe('Some text a policy reader wrote');
    expect(plainStepReason('Some text a policy reader wrote', 'ms')).toBe('“Some text a policy reader wrote”');
    expect(stepReason('Owns a "boat" in clause 3', 'ms')).toBe('Owns a "boat" in clause 3');
  });

  it('writes every reason in the SKAS example in BM, with no unquoted English template left', () => {
    const texts = new Set(skasWorldData.citizens.flatMap((citizen) =>
      (['original', 'amended'] as const).flatMap((version) => citizen.journey[version].steps.map((step) => step.text))));
    for (const text of texts) {
      expect(stepReason(text, 'ms'), text).not.toBe(text);
      const malay = plainStepReason(text, 'ms');
      expect(malay, text).not.toMatch(/“/);
      expect(malay.replace(/S Pay Global/g, ''), text).not.toMatch(/\b(?:clause|the|they|can't|acknowledge|activate|install)\b/i);
    }
  });
});

describe('appeal presentation', () => {
  const step = { label: 'Recipient list', clauseRef: '2', result: 'pass', kind: 'list' } as const;

  it('shows an appeal as unclear, never passed, with the clause that allows it', () => {
    const raw = { ...step, text: 'Not on the recipient list, but clause 2 allows an appeal' };
    expect(isAppealStep(raw)).toBe(true);
    expect(displayResult(raw)).toBe('unclear');
    expect(presentStep(raw, 'en')).toMatchObject({ clauseRef: '2', result: 'unclear' });
    expect(presentStep(raw, 'en').text).toBe('They are not on the recipient list. Clause 2 lets them appeal, so the result is not certain yet.');
    expect(presentStep(raw, 'ms').text).toContain('Fasal 2 membenarkan rayuan');
    expect(raw.result).toBe('pass');
    expect(isAppealStep({ ...raw, clauseRef: '7' })).toBe(false);
    expect(isAppealStep({ ...raw, result: 'blocked' })).toBe(false);
    expect(isAppealStep({ ...raw, text: 'On the recipient list that clause 2 relies on' })).toBe(false);
    expect(displayResult({ ...raw, text: 'On the recipient list that clause 2 relies on' })).toBe('pass');
  });

  it('avoids asserting list membership when it was unknown', () => {
    const raw = { ...step, text: "Clause 2 allows an appeal, so it doesn't matter whether they are on the recipient list" };
    expect(isAppealStep(raw)).toBe(true);
    expect(presentStep(raw, 'en').result).toBe('unclear');
    expect(presentStep(raw, 'en').text).toContain("We don't know if they are on the recipient list");
  });
});
