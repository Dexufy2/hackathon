import { describe, it, expect } from 'vitest';
import { splitClauses } from './clauseSplitter.js';
import { budiMadani } from './budiMadaniFixture.js';
import { skasRun } from './skasRunFixture.js';
import { strSara } from './strSaraFixture.js';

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

/** Gives the first line of a clause's text: its number and heading. */
function firstLine(text: string): string {
  return text.split('\n')[0] ?? '';
}

describe('splitClauses on the three in-app samples', () => {
  const samples = [
    {
      name: 'SKAS', pages: skasRun.pages, lastWords: 'are ineligible to claim benefits under this policy.',
      clauses: [
        ['1', 1, '1. POLICY OBJECTIVE'], ['2', 2, '2. ELIGIBILITY CRITERIA'], ['3', 2, '3. ASSISTANCE RATES AND DISBURSEMENT SCHEDULE'],
        ['4', 3, '4. DELIVERY MECHANISM AND REDEMPTION RULES'], ['5', 3, '5. EXCLUSIONS, EXPIRY, AND GOVERNANCE'],
      ],
    },
    {
      name: 'BUDI MADANI', pages: budiMadani.pages, lastWords: 'with no automatic rollover of unused monthly quotas.',
      clauses: [
        ['1', 1, '1. POLICY OBJECTIVE'], ['2', 2, '2. GEOGRAPHICAL SCOPE'], ['3', 2, '3. TARGETED ASSISTANCE TIERS AND ELIGIBILITY CRITERIA'],
        ['4', 2, '4. APPLICATION, VERIFICATION, AND DELIVERY'], ['5', 3, '5. EXCLUSIONS AND OPERATIONAL RESTRICTIONS'],
      ],
    },
    {
      name: 'STR & SARA', pages: strSara.pages, lastWords: 'into cash.',
      clauses: [
        ['1', 1, '1. POLICY OBJECTIVE'], ['2', 1, '2. ELIGIBILITY CRITERIA'], ['3', 2, '3. BENEFIT STRUCTURE AND ANNUAL PAYOUTS'],
        ['4', 2, '4. APPLICATION, VERIFICATION, AND DELIVERY'], ['5', 3, '5. COMPLIANCE AND DISQUALIFICATION'],
      ],
    },
  ];

  for (const sample of samples) {
    const clauses = splitClauses(sample.pages);

    it(`${sample.name}: splits into the five numbered sections of the PDF, with their pages and headings`, () => {
      expect(clauses.map(c => [c.id, c.page, firstLine(c.text)])).toEqual(sample.clauses);
    });

    it(`${sample.name}: leaves the page footers and the references list out of every clause`, () => {
      expect(clauses.filter(c => /Page \d+ of 3/.test(c.text)).map(c => c.id)).toEqual([]);
      const last = clauses.at(-1)?.text ?? '';
      expect(last.endsWith(sample.lastWords)).toBe(true);
      expect(last).not.toMatch(/REFERENCES|Official Portal|https:/);
    });
  }

  it('keeps the last item of a numbered list inside its section, even when its number follows the section number', () => {
    expect(splitClauses(skasRun.pages).find(c => c.id === '2')?.text).toMatch(/\n3\. Category and Gross Monthly Income Thresholds:/);
    const eligibility = splitClauses(strSara.pages).find(c => c.id === '2')?.text ?? '';
    expect(eligibility).toMatch(/\n3\. Single Individuals: Aged 21 to 59 years/);
    expect(splitClauses(strSara.pages).find(c => c.id === '3')?.text).not.toMatch(/Single Individuals: Aged 21 to 59 years \(or/);
  });

  it('reads the same clause words as the SKAS run for a clause it split right, without the footer and references', () => {
    const stored = skasRun.clausesV1.find(c => c.id === '4')?.text;
    expect(splitClauses(skasRun.pages).find(c => c.id === '4')?.text).toBe(stored);
  });

  it('tells a list item from a heading when the headings are in sentence case', () => {
    const pages = [[
      '1. Purpose of the scheme', 'Cash aid for families.', '2. Who qualifies', 'The following people qualify:',
      '1. Households: income RM2,500 and below.', '2. Seniors: aged 60 and above.', '3. Singles: aged 21 to 59.',
      '3. Payments', 'Paid monthly.', '4. How to apply', 'Apply online.',
    ].join('\n')];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => [c.id, firstLine(c.text)])).toEqual([
      ['1', '1. Purpose of the scheme'], ['2', '2. Who qualifies'], ['3', '3. Payments'], ['4', '4. How to apply'],
    ]);
    expect(clauses[1]?.text).toMatch(/3\. Singles: aged 21 to 59\.$/);
  });

  it('starts a clause at a short-title heading after a list in a document whose other headings are in capitals', () => {
    const pages = [[
      '1. PURPOSE', 'Cash aid for families.', '2. ELIGIBILITY', 'The following may apply:',
      '1. Households earning RM2,500 and below.', '2. Seniors aged 60 and above.',
      '3. Application process', 'Apply in the app.', '4. PAYMENT', 'Paid monthly.',
    ].join('\n')];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => [c.id, firstLine(c.text)])).toEqual([
      ['1', '1. PURPOSE'], ['2', '2. ELIGIBILITY'], ['3', '3. Application process'], ['4', '4. PAYMENT'],
    ]);
    expect(clauses[1]?.text).toMatch(/2\. Seniors aged 60 and above\.$/);
  });

  it('reads the heading style from more than the first clause, so a run-on first clause swallows no heading', () => {
    const pages = [[
      '1. PURPOSE This policy sets out cash aid for families.', '2. ELIGIBILITY', 'The following may apply:',
      '1. Households: income RM2,500 and below.', '2. Seniors: aged 60 and above.', '3. Singles: aged 21 to 59.',
      '3. PAYMENT', 'Paid monthly.', '4. APPEALS', 'Appeal within 30 days.',
    ].join('\n')];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => [c.id, firstLine(c.text)])).toEqual([
      ['1', '1. PURPOSE This policy sets out cash aid for families.'], ['2', '2. ELIGIBILITY'], ['3', '3. PAYMENT'],
      ['4', '4. APPEALS'],
    ]);
    expect(clauses[1]?.text).toMatch(/3\. Singles: aged 21 to 59\.$/);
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

  it('ends the back matter at the line that starts the next clause', () => {
    const pages = [[
      '1. PURPOSE', 'Cash aid for families.', '2. WHO QUALIFIES', 'Households.', '3. PAYMENT', 'Paid monthly.',
      'Sources', 'Household Income Survey 2022', '4. APPEALS', 'Appeal within 30 days.',
    ].join('\n')];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['1', '2', '3', '4']);
    expect(clauses[2]?.text).toBe('3. PAYMENT\nPaid monthly.');
    expect(clauses[3]?.text).toBe('4. APPEALS\nAppeal within 30 days.');
  });

  it('keeps a numbered references list out even when its numbers run past the next clause number', () => {
    const pages = [[
      '1. PURPOSE', 'Cash aid.', '2. WHO QUALIFIES', 'Households.', '3. PAYMENT', 'Paid monthly.', 'References',
      '1. Ministry of Finance (2025). Budget 2026.', '2. DOSM (2023). Household Income Survey.',
      '3. LHDN (2026). STR portal.', '4. BSN (2026). Branch list.', '5. JPN (2026). Civil registry.',
    ].join('\n')];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['1', '2', '3']);
    expect(clauses[2]?.text).toBe('3. PAYMENT\nPaid monthly.');
  });

  it('keeps a numbered references list out when the clauses are sentences like the references', () => {
    const pages = [[
      '1. The applicant must be a Malaysian citizen.', '2. Household income must not exceed RM5,000.',
      '3. Aid is paid monthly.', 'References', '1. Ministry of Finance (2025). Budget 2026.',
      '2. DOSM (2023). Household Income Survey.', '3. LHDN (2026). STR portal.', '4. BSN (2026). Branch list.',
    ].join('\n')];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['1', '2', '3']);
    expect(clauses[2]?.text).toBe('3. Aid is paid monthly.');
  });

  it('reads a Rujukan letterhead field before the first clause as heading text, not back matter', () => {
    const pages = ['Rujukan:\nMOF.600-2/1/3\n1. TUJUAN\nBantuan tunai.\n2. SYARAT\nWarganegara Malaysia.'];
    const clauses = splitClauses(pages);
    expect(clauses.map(c => c.id)).toEqual(['1', '2']);
    expect(clauses[0]?.heading).toBe('Rujukan: MOF.600-2/1/3');
  });

  it('never treats a references heading inside a sentence as back matter', () => {
    const pages = ['1. Purpose\nReferences to the STR list mean the 2026 list.\n2. Who qualifies'];
    expect(splitClauses(pages).map(c => c.id)).toEqual(['1', '2']);
  });
});
