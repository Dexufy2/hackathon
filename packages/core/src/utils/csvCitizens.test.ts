import { describe, it, expect } from 'vitest';
import type { Citizen, FactKey } from '../types/citizen.js';
import { CitizenSchema, FactKeySchema } from '../types/citizen.js';
import { guessMapping, isBlankRow, normaliseValue, rowsToCitizens } from './csvCitizens.js';
import { pickName } from './malaysianNames.js';

/** Finds one fact of a citizen by key. */
function factOf(citizen: Citizen | undefined, key: FactKey) {
  return citizen?.facts.find(fact => fact.key === key);
}

describe('normaliseValue', () => {
  it.each([
    ['householdIncome', 'RM 4,200', 4200], ['householdIncome', '4200.00', 4200],
    ['appAccess', 'Ya', 'usable'], ['appAccess', 'tidak', 'not_usable'], ['counterReachable', 'yes', true],
  ])('normalises %s %s', (k, raw, v) => expect(normaliseValue(k as FactKey, raw)).toEqual({ ok: true, value: v }));

  it.each([
    ['householdIncome', 'rm4,670.50', 4670.5], ['householdIncome', '4 200', 4200],
    ['age', ' 42 ', 42], ['eligibleChildren', '0', 0], ['eligibleChildren', '2.0', 2],
    ['hasHelper', 'TIDAK', false], ['onRecipientList', 'Y', true], ['counterReachable', '0', false],
    ['appAccess', 'not_usable', 'not_usable'], ['appAccess', 'Usable', 'usable'],
    ['state', 'swk', 'SWK'], ['state', 'Kuala Lumpur', 'KUL'], ['state', 'W.P. Kuala Lumpur', 'KUL'],
    ['state', 'Penang', 'PNG'], ['state', 'Pulau Pinang', 'PNG'], ['state', 'Negeri Sembilan', 'NSN'],
    ['householdType', 'Berkahwin', 'married'], ['householdType', 'Ibu Tunggal', 'single_parent'],
    ['householdType', 'bapa tunggal', 'single_parent'], ['householdType', 'balu', 'widowed'],
    ['householdType', 'bercerai', 'divorced'],
    ['householdType', 'Bujang', 'single'], ['householdType', 'single_parent', 'single_parent'],
    ['actsOnDay', 'after_deadline', 'after_deadline'], ['actsOnDay', 'In_Window', 'in_window'],
  ])('also reads %s %s', (k, raw, v) => expect(normaliseValue(k as FactKey, raw)).toEqual({ ok: true, value: v }));

  it.each([
    ['age', 'abc', 'Age "abc" can\'t be read'], ['age', '4.5', 'Age "4.5" can\'t be read'],
    ['age', '-1', 'Age "-1" can\'t be read'], ['householdIncome', '12abc', 'Household income "12abc" can\'t be read'],
    ['householdIncome', '0x10', 'Household income "0x10" can\'t be read'],
    ['counterReachable', 'maybe', 'Can reach a counter "maybe" can\'t be read'],
    ['state', 'Atlantis', 'State "Atlantis" can\'t be read'],
  ])('refuses %s %s with a plain reason', (k, raw, reason) =>
    expect(normaliseValue(k as FactKey, raw)).toEqual({ ok: false, reason }));

  it.each(['Duda', 'janda'])('reads %s as an unknown household type, since it may mean divorced or widowed', raw =>
    expect(normaliseValue('householdType', raw)).toEqual({ ok: true, value: 'unknown' }));

  it('calls a blank value empty, naming the fact', () => {
    expect(normaliseValue('age', '   ')).toEqual({ ok: false, reason: 'Age is empty' });
    expect(normaliseValue('householdIncome', '')).toEqual({ ok: false, reason: 'Household income is empty' });
  });
});

describe('guessMapping', () => {
  it('guesses Malay and English headers', () => {
    expect(guessMapping(['Pendapatan Isi Rumah', 'Umur', 'State'])).toEqual({ 'Pendapatan Isi Rumah': 'householdIncome', Umur: 'age', State: 'state' });
  });

  it('tells household income from household type and reads underscores and dashes as spaces', () => {
    expect(guessMapping(['Jenis Isi Rumah', 'Household income', 'boleh_guna_app', 'kaunter-dekat'])).toEqual({
      'Jenis Isi Rumah': 'householdType', 'Household income': 'householdIncome',
      boleh_guna_app: 'appAccess', 'kaunter-dekat': 'counterReachable',
    });
  });

  it('gives each fact to its first matching header and leaves the rest out', () => {
    expect(guessMapping(['Nama', 'Umur', 'Age', 'Percentage', 'App usage'])).toEqual({ Umur: 'age', 'App usage': 'appAccess' });
  });

  it('reads a typical Malaysian aid list, leaving names, numbers and IC columns out', () => {
    const headers = ['Bil', 'Nama Penerima', 'No. KP Penerima', 'Umur', 'Negeri', 'Pendapatan Isi Rumah (RM)', 'Status Penerima'];
    const mapping = guessMapping(headers);
    expect(mapping).toEqual({
      Umur: 'age', Negeri: 'state', 'Pendapatan Isi Rumah (RM)': 'householdIncome', 'Status Penerima': 'onRecipientList',
    });
    const r = rowsToCitizens([['1', 'Ahmad bin Ali', '800101-13-5555', '45', 'Sarawak', 'RM 3,900', 'Ya']], headers, mapping);
    expect(r.rejected).toEqual([]);
    expect(factOf(r.citizens[0], 'onRecipientList')).toEqual({ key: 'onRecipientList', value: true, source: 'data' });
  });

  it.each([
    [['No', 'Recipient name', 'Age', 'State', 'Household income'], { Age: 'age', State: 'state', 'Household income': 'householdIncome' }],
    [['Nama Penjaga', 'Ada pembantu'], { 'Ada pembantu': 'hasHelper' }],
    [['Kategori Pendapatan', 'Pendapatan'], { Pendapatan: 'householdIncome' }],
    [['Umur Anak', 'Bilangan Anak'], { 'Bilangan Anak': 'eligibleChildren' }],
  ])('leaves out a qualified or two-fact header: %j', (headers, expected) => expect(guessMapping(headers)).toEqual(expected));

  it('ignores a yes/no answer hint in a header', () => {
    expect(guessMapping(['Has helper (yes/no)', 'Can reach counter (Y/N)'])).toEqual({
      'Has helper (yes/no)': 'hasHelper', 'Can reach counter (Y/N)': 'counterReachable',
    });
  });
});

describe('rowsToCitizens', () => {
  it('rejects blank income with a row number, not silently', () => {
    const r = rowsToCitizens([['', 'Ya'], ['3900', 'Tidak']], ['pendapatan', 'boleh_guna_app'], { pendapatan: 'householdIncome', boleh_guna_app: 'appAccess' });
    expect(r.rejected).toEqual([{ row: 1, reason: 'Household income is empty' }]);
    expect(r.citizens).toHaveLength(1);
  });

  it('numbers citizens by their row, so a rejected row leaves a gap', () => {
    const r = rowsToCitizens([['', 'Ya'], ['3900', 'Tidak']], ['pendapatan', 'boleh_guna_app'], { pendapatan: 'householdIncome', boleh_guna_app: 'appAccess' });
    const [citizen] = r.citizens;
    expect(citizen).toMatchObject({
      id: 'CZ-ROW-0002', name: pickName(2).name, story: 'From your list, row 2.',
      origin: 'private_row', round: 1, createdInVersion: 1,
    });
    expect(CitizenSchema.safeParse(citizen).success).toBe(true);
  });

  it('gives every fact exactly once: mapped values from data, unmapped ones unknown', () => {
    const r = rowsToCitizens([['3900', 'Tidak']], ['pendapatan', 'boleh_guna_app'], { pendapatan: 'householdIncome', boleh_guna_app: 'appAccess' });
    const [citizen] = r.citizens;
    expect(citizen?.facts.map(fact => fact.key)).toEqual(FactKeySchema.options);
    expect(factOf(citizen, 'householdIncome')).toEqual({ key: 'householdIncome', value: 3900, source: 'data' });
    expect(factOf(citizen, 'appAccess')).toEqual({ key: 'appAccess', value: 'not_usable', source: 'data' });
    expect(factOf(citizen, 'age')).toEqual({ key: 'age', value: 'unknown', source: 'unknown' });
  });

  it('treats a blank or missing cell in a mapped column as unknown, except income', () => {
    const r = rowsToCitizens([['3900', ''], ['4100']], ['income', 'age'], { income: 'householdIncome', age: 'age' });
    expect(r.rejected).toEqual([]);
    expect(r.citizens.map(citizen => factOf(citizen, 'age'))).toEqual([
      { key: 'age', value: 'unknown', source: 'unknown' }, { key: 'age', value: 'unknown', source: 'unknown' },
    ]);
  });

  it('rejects a row whose mapped value cannot be read, naming the fact', () => {
    const r = rowsToCitizens([['3900', 'abc'], ['4100', '61']], ['income', 'umur'], { income: 'householdIncome', umur: 'age' });
    expect(r.rejected).toEqual([{ row: 1, reason: 'Age "abc" can\'t be read' }]);
    expect(r.citizens.map(citizen => citizen.id)).toEqual(['CZ-ROW-0002']);
  });

  it('marks a value that reads as unknown, such as Janda, as unknown rather than from data', () => {
    const r = rowsToCitizens([['3900', 'Janda']], ['income', 'status'], { income: 'householdIncome', status: 'householdType' });
    expect(factOf(r.citizens[0], 'householdType')).toEqual({ key: 'householdType', value: 'unknown', source: 'unknown' });
  });

  it('uses the first column when two columns map to the same fact', () => {
    const r = rowsToCitizens([['3900', '9999']], ['gaji', 'income'], { gaji: 'householdIncome', income: 'householdIncome' });
    expect(factOf(r.citizens[0], 'householdIncome')?.value).toBe(3900);
  });

  it('skips a blank row without a citizen or a rejection, and later rows keep their file row numbers', () => {
    const rows = [['3900', 'Ya'], ['', ''], [' '], ['4100', 'abc'], ['4200', 'Tidak']];
    const r = rowsToCitizens(rows, ['pendapatan', 'boleh_guna_app'], { pendapatan: 'householdIncome', boleh_guna_app: 'appAccess' });
    expect(r.rejected).toEqual([{ row: 4, reason: 'Can use the app "abc" can\'t be read' }]);
    expect(r.citizens.map(citizen => citizen.id)).toEqual(['CZ-ROW-0001', 'CZ-ROW-0005']);
    expect(r.citizens[1]).toMatchObject({ name: pickName(5).name, story: 'From your list, row 5.' });
  });
});

describe('isBlankRow', () => {
  it('reads a row as blank only when every cell is empty or spaces', () => {
    expect([[], [''], ['', ' '], ['', '0'], ['x']].map(isBlankRow)).toEqual([true, true, true, false, false]);
  });
});
