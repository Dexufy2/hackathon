import { describe, it, expect } from 'vitest';
import { splitClauses } from './clauseSplitter.js';
import { skasRun } from './skasRunFixture.js';

describe('splitClauses', () => {
  it('splits numbered clauses and keeps page numbers', () => {
    const pages = ['SKAS 2026\n1. Purpose of aid\nHelps households.\n2. Category 1 household', 'income RM5,000 or below.\n2.1 Children must be unmarried.\n(a) aged 18 or below'];
    const c = splitClauses(pages);
    expect(c.map(x => x.id)).toEqual(['1', '2', '2.1']);
    expect(c[1]?.text).toContain('income RM5,000 or below.');
    expect(c[1]?.page).toBe(1);
    expect(c[2]?.text).toContain('(a) aged 18 or below');
  });
  it('reads Malay clause words', () => {
    expect(splitClauses(['Fasal 3 Syarat kelayakan\nPendapatan isi rumah']).map(c => c.id)).toEqual(['3']);
  });
  it('falls back to paragraphs when nothing is numbered', () => {
    expect(splitClauses(['First para.\n\nSecond para.']).map(c => c.id)).toEqual(['P1', 'P2']);
  });
  it('keeps text before the first clause as its heading', () => {
    expect(splitClauses(['SKAS 2026\n1. Purpose'])[0]?.heading).toBe('SKAS 2026');
  });
  it('ignores body lines that start with a number out of sequence', () => {
    const c = splitClauses(['1. Purpose\n2. Payment is in phases:\n10 March, 15 May and 2026 in total.\n3. To claim']);
    expect(c.map(x => x.id)).toEqual(['1', '2', '3']);
    const d = splitClauses(['1. Purpose\n2026 was the year.\n2. Next']);
    expect(d.map(x => x.id)).toEqual(['1', '2']);
    expect(d[0]?.text).toContain('2026 was the year.');
  });
  it('keeps a clause that follows a small numbering gap', () => {
    expect(splitClauses(['1. A\n2. B\n4. D']).map(x => x.id)).toEqual(['1', '2', '4']);
  });
  it('starts at clause 2 or 3 when earlier clauses are missing', () => {
    expect(splitClauses(['3. Third\ntext\n4. Fourth']).map(x => x.id)).toEqual(['3', '4']);
  });
  it('does not start on a year or date at the top', () => {
    expect(splitClauses(['2026 was a hard year\n10 March payment\n\nMore text']).map(x => x.id)).toEqual(['P1', 'P2']);
  });

  it('recognizes Bahasa Melayu and English structural headers with Arabic, Roman, and letter IDs', () => {
    const pages = [
      [
        'Bahagian I: Pengenalan',
        'Dasar ini terpakai kepada semua pemohon.',
        'Perkara 1 Permohonan hendaklah dibuat secara dalam talian.',
        'Bab 2: Pelaksanaan',
        '1. Semakan kelayakan dijalankan setiap bulan.',
        'Jadual 1: Kadar Bantuan',
        '| Kategori | Jumlah |',
        '| --- | --- |',
        '| 1. Isi Rumah | RM5,000 |',
        'Lampiran A: Borang Akuan',
        'Tandatangan pemohon diperlukan.',
      ].join('\n'),
    ];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['Bahagian I', '1', 'Bab 2 - 1', 'Jadual 1', 'Lampiran A']);
    expect(clauses[0]?.text).toContain('Dasar ini terpakai');
    expect(clauses[2]?.heading).toBe('Bab 2: Pelaksanaan');
    expect(clauses[3]?.text).toContain('| 1. Isi Rumah | RM5,000 |');
    expect(clauses[4]?.text).toContain('Tandatangan pemohon diperlukan.');
  });

  it('strips Markdown heading hashes for matching while preserving line text', () => {
    const pages = [
      '## Bahagian A: Kelayakan\n### 1. Syarat Asas\nWarganegara Malaysia.\n#### Fasal 2 Had Umur\nBerumur 18 tahun ke atas.',
    ];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['1', '2']);
    expect(clauses[0]?.heading).toBe('## Bahagian A: Kelayakan');
    expect(clauses[0]?.text).toContain('### 1. Syarat Asas');
    expect(clauses[1]?.text).toContain('#### Fasal 2 Had Umur');
  });

  it('disambiguates clause IDs deterministically when numbering resets under a later Bahagian', () => {
    const pages = [
      [
        'Bahagian A: Kelayakan',
        '1. Warganegara Malaysia',
        '2. Pendapatan isi rumah',
        'Bahagian B: Pembayaran',
        '1. Bayaran dibuat secara berperingkat',
        '2. Penyaluran ke akaun bank',
      ].join('\n'),
    ];
    const clauses = splitClauses(pages);
    const ids = clauses.map(c => c.id);
    expect(ids).toEqual(['1', '2', 'Bahagian B - 1', 'Bahagian B - 2']);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('never splits mid-table even when table rows start with numbers', () => {
    const pages = [
      [
        '1. Jadual Kadar Bantuan',
        '| Bil | Kategori | Jumlah |',
        '| --- | --- | --- |',
        '| 1. Isi Rumah | B40 | RM5,000 |',
        '| 2 | Warga Emas | RM1,000 |',
        '2. Syarat Tambahan',
        'Kategori | Had',
        '--- | ---',
        '1. Bujang | RM2,500',
        '3. Penutup',
      ].join('\n'),
    ];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['1', '2', '3']);
    expect(clauses[0]?.text).toContain('| 1. Isi Rumah | B40 | RM5,000 |');
    expect(clauses[0]?.text).toContain('| 2 | Warga Emas | RM1,000 |');
    expect(clauses[1]?.text).toContain('1. Bujang | RM2,500');
  });

  it('keeps Markdown tables intact in paragraph fallback mode', () => {
    const pages = [
      'Pengenalan dasar.\n\n| Kategori | Kadar |\n| --- | --- |\n\n| 1 | RM500 |\n\nPenutup.',
    ];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['P1', 'P2', 'P3']);
    expect(clauses[1]?.text).toContain('| 1 | RM500 |');
  });

  it('does not treat prose starting with Bahagian or Part as structural headers', () => {
    const pages = ['Bahagian ini menerangkan skop dasar.\n\nPart of the aid is paid monthly.'];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['P1', 'P2']);
  });
});

describe('splitClauses on the SKAS sample run', () => {
  const clauses = splitClauses(skasRun.pages);

  it('keeps the five clauses and their pages', () => {
    expect(clauses.map(c => [c.id, c.page])).toEqual([['1', 1], ['2', 2], ['3', 2], ['4', 3], ['5', 3]]);
  });

  it('leaves the page footers out of every clause', () => {
    expect(clauses.filter(c => /Page \d+ of 3/.test(c.text)).map(c => c.id)).toEqual([]);
    expect(clauses[0]?.text.endsWith('premises within Sarawak [1].')).toBe(true);
  });

  it('leaves the references list out of the last clause', () => {
    const last = clauses.at(-1)?.text ?? '';
    expect(last.endsWith('are ineligible to claim benefits under this policy.')).toBe(true);
    expect(last).not.toMatch(/REFERENCES|ukas\.sarawak|Official Portal/);
  });

  it('reads the same clause words as the run, without the footer and references', () => {
    const stored = skasRun.clausesV1.find(c => c.id === '4')?.text;
    expect(clauses.find(c => c.id === '4')?.text).toBe(stored);
  });
});

describe('page footers and back matter', () => {
  it('drops Malay footers and a bare page number, but keeps body text that ends with a page', () => {
    const pages = ['1. Tujuan\nBantuan tunai.\nHalaman 1 daripada 2', '2. Syarat\nSee the form on page 4\nPage 2'];
    expect(splitClauses(pages).map(c => c.text)).toEqual(['1. Tujuan\nBantuan tunai.', '2. Syarat\nSee the form on page 4']);
  });

  it('drops a Rujukan list, then keeps an appendix that follows it', () => {
    const pages = ['1. Tujuan\nBantuan tunai.\nRujukan:\n1. Laman rasmi.\n2. Garis panduan.', 'Lampiran A\nBorang permohonan.'];
    expect(splitClauses(pages).map(c => [c.id, c.text])).toEqual([['1', '1. Tujuan\nBantuan tunai.'], ['Lampiran A', 'Lampiran A\nBorang permohonan.']]);
  });

  it('never treats a references heading inside a sentence as back matter', () => {
    const pages = ['1. Purpose\nReferences to the STR list mean the 2026 list.\n2. Who qualifies'];
    expect(splitClauses(pages).map(c => c.id)).toEqual(['1', '2']);
  });
});
