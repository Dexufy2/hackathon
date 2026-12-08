import { describe, expect, it } from 'vitest';
import { detectLanguage, policyLanguage } from './policyLanguage.js';
import { skasRun } from './skasRunFixture.js';
import { fixtureModel } from './testFixtures.js';

const MALAY_POLICY = [
  'Fasal 4. Isi rumah yang layak ialah isi rumah dengan pendapatan bulanan kasar RM5,000 dan ke bawah.',
  'Penerima hendaklah membuat pengesahan melalui aplikasi atau di kaunter yang dibenarkan dalam tempoh 30 hari.',
  'Bantuan ini tidak boleh dipindahkan kepada orang lain.',
].join('\n');

describe('detectLanguage', () => {
  it('reads the SKAS policy as English, Malay programme names and all', () => {
    expect(policyLanguage(skasRun.clausesV1)).toBe('en');
    expect(policyLanguage(fixtureModel(['app']).clauses)).toBe('en');
  });

  it('reads a Bahasa Melayu policy as Malay, even with an English word or two', () => {
    expect(detectLanguage(MALAY_POLICY)).toBe('ms');
    expect(detectLanguage(`${MALAY_POLICY}\nSee the SPay Global app.`)).toBe('ms');
  });

  it('reads an empty or wordless text as English', () => {
    expect(detectLanguage('')).toBe('en');
    expect(detectLanguage('RM5,000 | 2026')).toBe('en');
  });
});
