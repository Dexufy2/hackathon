import { describe, expect, it } from 'vitest';
import {
  cleanExtractedPages,
  extractImagesFromOperatorList,
  prioritizeVisionPages,
  triagePdfPages,
  type PdfPageInspection,
} from './pdfTriage.js';

const OPS = {
  save: 10,
  restore: 11,
  transform: 12,
  paintImageMaskXObject: 83,
  paintImageXObject: 85,
  paintInlineImageXObject: 86,
};

function makePage(overrides: Partial<PdfPageInspection> & { pageNumber: number }): PdfPageInspection {
  const text = overrides.cleanedText ?? '1. Recipients must be Sarawakian citizens earning RM5,000 or below per month to qualify for this assistance.';
  return {
    rawText: overrides.rawText ?? text,
    cleanedText: text,
    isToc: false,
    pageWidth: 595,
    pageHeight: 842,
    images: [],
    ...overrides,
  };
}

describe('cleanExtractedPages', () => {
  it('strips repeated headers, footers, and standalone page numbers while keeping clauses intact', () => {
    const pages = [
      'KEMENTERIAN KEWANGAN MALAYSIA\n1. Eligibility covers households earning RM5,000 or below.\n12\nSULIT - KEGUNAAN RASMI',
      'KEMENTERIAN KEWANGAN MALAYSIA\n2. Recipients must hold a K identification card.\n- 13 -\nSULIT - KEGUNAAN RASMI',
      'KEMENTERIAN KEWANGAN MALAYSIA\n12. If a recipient is bedridden, approach the Welfare Department.\nMuka Surat 3 / 50\nSULIT - KEGUNAAN RASMI',
      'KEMENTERIAN KEWANGAN MALAYSIA\n13. Help is available via phone or counter.\nPage 4 of 50\nHalaman 4\n4 / 50\nSULIT - KEGUNAAN RASMI',
    ];

    const cleaned = cleanExtractedPages(pages);
    expect(cleaned.tocPages).toEqual([]);
    for (const page of cleaned.pages) {
      expect(page).not.toContain('KEMENTERIAN KEWANGAN MALAYSIA');
      expect(page).not.toContain('SULIT - KEGUNAAN RASMI');
      expect(page).not.toContain('Muka Surat');
      expect(page).not.toContain('Page 4 of 50');
      expect(page).not.toContain('Halaman 4');
      expect(page).not.toContain('4 / 50');
    }
    expect(cleaned.pages[0]).toBe('1. Eligibility covers households earning RM5,000 or below.');
    expect(cleaned.pages[2]).toBe('12. If a recipient is bedridden, approach the Welfare Department.');
  });

  it('strips Isi Kandungan / Table of Contents pages and records their page numbers', () => {
    const pages = [
      'GARIS PANDUAN SKAS 2026\nDokumen Rasmi Bantuan Asas Sarawak untuk rujukan pegawai program.',
      [
        'ISI KANDUNGAN',
        '1.0 Pengenalan ...................... 3',
        '2.0 Syarat Kelayakan ................ 4',
        '3.0 Kadar Bantuan ................... 6',
        'Jadual 1: Kategori Penerima ......... 8',
      ].join('\n'),
      [
        '4.0 Prosedur Permohonan ............. 10',
        '5.0 Rayuan dan Semakan .............. 12',
        '6.0 Penutup ......................... 15',
        'Lampiran A .......................... 16',
      ].join('\n'),
      '1. Eligibility applies to Malaysian citizens residing in Sarawak earning RM5,000 or below.',
    ];

    const cleaned = cleanExtractedPages(pages);
    expect(cleaned.tocPages).toEqual([2, 3]);
    expect(cleaned.pages[1]).toBe('');
    expect(cleaned.pages[2]).toBe('');
    expect(cleaned.pages[3]).toContain('1. Eligibility applies');
  });
});

describe('extractImagesFromOperatorList', () => {
  it('tracks save/restore/transform CTM stacks accurately to compute image dimensions and area ratio', () => {
    const opList = {
      fnArray: [
        OPS.save,
        OPS.transform, // tiny 50x50 crest at top-left
        OPS.paintImageXObject,
        OPS.restore,
        OPS.save,
        OPS.transform, // 400x300 diagram
        OPS.paintInlineImageXObject,
        OPS.restore,
      ],
      argsArray: [
        [],
        [50, 0, 0, 50, 40, 760],
        ['img_crest', 100, 100],
        [],
        [],
        [400, 0, 0, 300, 90, 200],
        [{}],
        [],
      ],
    };

    const boxes = extractImagesFromOperatorList(opList, OPS, 595, 842);
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toMatchObject({ key: 'img_crest', width: 50, height: 50 });
    expect(boxes[0]!.areaRatio).toBeCloseTo((50 * 50) / (595 * 842), 5);
    expect(boxes[1]).toMatchObject({ width: 400, height: 300 });
    expect(boxes[1]!.areaRatio).toBeCloseTo((400 * 300) / (595 * 842), 5);
  });
});

describe('triagePdfPages', () => {
  it('ignores tiny ministry crests and repeated header logos/watermarks, flagging only large unique images', () => {
    const tinyCrest = { key: 'crest', signature: 'geo:60x60@48,756', width: 60, height: 60, areaRatio: 0.007 };
    const repeatedWatermark = { key: 'wm_1', signature: 'geo:300x200@144,300', width: 300, height: 200, areaRatio: 0.12 };
    const uniqueFlowchart = { key: 'diagram_p3', signature: 'geo:450x320@72,180', width: 450, height: 320, areaRatio: 0.28 };

    const inspections: PdfPageInspection[] = [
      makePage({ pageNumber: 1, images: [tinyCrest, repeatedWatermark] }),
      makePage({ pageNumber: 2, images: [tinyCrest, { ...repeatedWatermark, key: 'wm_2' }] }),
      makePage({ pageNumber: 3, images: [tinyCrest, { ...repeatedWatermark, key: 'wm_3' }, uniqueFlowchart] }),
      makePage({ pageNumber: 4, images: [tinyCrest, { ...repeatedWatermark, key: 'wm_4' }] }),
    ];

    const result = triagePdfPages(inspections);
    expect(result.flaggedPages).toEqual([3]);
    expect(result.reasons[3]).toEqual(['large_unique_image']);
  });

  it('flags scanned / low-text pages while never flagging stripped TOC pages', () => {
    const inspections: PdfPageInspection[] = [
      makePage({ pageNumber: 1 }),
      makePage({ pageNumber: 2, cleanedText: '', isToc: true, images: [{ key: 'toc_img', width: 500, height: 700, areaRatio: 0.7 }] }),
      makePage({ pageNumber: 3, cleanedText: 'Scanned page', images: [{ key: 'scan_p3', width: 580, height: 820, areaRatio: 0.95 }] }),
    ];

    const result = triagePdfPages(inspections);
    expect(result.flaggedPages).toEqual([3]);
    expect(result.reasons[3]).toContain('scanned_or_low_text');
  });

  it('flags a garbled flattened Jadual/Lampiran table page and skips clean Markdown pipe tables', () => {
    const garbledJadual = [
      'Jadual 1: Kadar Bantuan Mengikut Kategori',
      'Kategori',
      'Pendapatan',
      'Umur',
      'Kadar',
      'Kategori 1',
      '<= RM5,000',
      'Tiada had',
      'RM1,100',
      'Kategori 2',
      '<= RM2,500',
      '21-59',
      'RM375',
    ].join('\n');

    const cleanPipeTable = [
      'Jadual 2: Kadar Bantuan',
      '| Kategori | Pendapatan | Kadar |',
      '| --- | --- | --- |',
      '| Kategori 1 | <= RM5,000 | RM1,100 |',
    ].join('\n');

    const spans = [
      { text: 'Kategori', x: 50, y: 700, width: 45, height: 10 },
      { text: 'Pendapatan', x: 200, y: 700, width: 55, height: 10 },
      { text: 'Kadar', x: 400, y: 700, width: 30, height: 10 },
      { text: 'Isi Rumah', x: 50, y: 680, width: 50, height: 10 },
      { text: 'RM5,000', x: 200, y: 680, width: 45, height: 10 },
      { text: 'RM1,100', x: 400, y: 680, width: 45, height: 10 },
      { text: 'Bujang', x: 50, y: 660, width: 40, height: 10 },
      { text: 'RM2,500', x: 200, y: 660, width: 45, height: 10 },
      { text: 'RM375', x: 400, y: 660, width: 35, height: 10 },
      { text: 'Warga Emas', x: 50, y: 640, width: 60, height: 10 },
      { text: 'RM5,000', x: 200, y: 640, width: 45, height: 10 },
      { text: 'RM600', x: 400, y: 640, width: 35, height: 10 },
      { text: 'OKU', x: 50, y: 620, width: 25, height: 10 },
      { text: 'RM5,000', x: 200, y: 620, width: 45, height: 10 },
      { text: 'RM500', x: 400, y: 620, width: 35, height: 10 },
    ];

    const inspections: PdfPageInspection[] = [
      makePage({ pageNumber: 1 }),
      makePage({ pageNumber: 2, cleanedText: garbledJadual }),
      makePage({ pageNumber: 3, cleanedText: cleanPipeTable }),
      makePage({ pageNumber: 4, cleanedText: 'Lampiran A: Ringkasan Kategori Penerima Bantuan\nIsi Rumah RM5000 RM1100\nBujang RM2500 RM375\nWarga Emas RM5000 RM600\nOKU RM5000 RM500', textSpans: spans }),
    ];

    const result = triagePdfPages(inspections);
    expect(result.flaggedPages).toEqual([2, 4]);
    expect(result.reasons[2]).toEqual(['garbled_table']);
    expect(result.reasons[4]).toEqual(['garbled_table']);
  });

  it('does not false-positive on normal BM prose mentioning Kategori, Kadar Bantuan, or indented clauses', () => {
    const bmProseWithKategori = [
      '3.1 Kelayakan Kategori Penerima Bantuan Kerajaan Negeri Sarawak',
      'Pemohon dalam kategori isi rumah hendaklah merupakan warganegara Malaysia yang bermastautin tetap di Sarawak.',
      'Kadar Bantuan yang ditetapkan adalah tertakluk kepada semakan pendapatan isi rumah terkini daripada LHDNM.',
      'Sekiranya pemohon termasuk dalam kategori warga emas tanpa pasangan, permohonan boleh dibuat melalui pejabat daerah.',
      'Semua maklumat kategori pendapatan akan disahkan secara automatik melalui pangkalan data rasmi kerajaan negeri.',
    ].join('\n');

    const indentedClauses = [
      '4.0 Prosedur Permohonan dan Semakan',
      '1.1   Pemohon hendaklah mengemukakan salinan kad pengenalan yang sah di kaunter perkhidmatan berhampiran.',
      '(a)   Dokumen sokongan pendapatan bulanan bagi tempoh tiga bulan terkini hendaklah dilampirkan bersama.',
      '(b)   Pengesahan ketua kampung diperlukan sekiranya pemohon bekerja sendiri tanpa penyata gaji rasmi.',
      '1.2   Permohonan yang tidak lengkap akan dikembalikan kepada pemohon untuk tindakan pembetulan segera.',
    ].join('\n');

    const clauseSpans = [
      { text: '1.1', x: 50, y: 700, width: 18, height: 10 },
      { text: 'Pemohon hendaklah', x: 100, y: 700, width: 100, height: 10 },
      { text: 'mengemukakan salinan', x: 240, y: 700, width: 110, height: 10 },
      { text: '(a)', x: 50, y: 680, width: 15, height: 10 },
      { text: 'Dokumen sokongan', x: 100, y: 680, width: 95, height: 10 },
      { text: 'pendapatan bulanan', x: 235, y: 680, width: 105, height: 10 },
      { text: '(b)', x: 50, y: 660, width: 15, height: 10 },
      { text: 'Pengesahan ketua', x: 100, y: 660, width: 90, height: 10 },
      { text: 'kampung diperlukan', x: 230, y: 660, width: 100, height: 10 },
    ];

    const inspections: PdfPageInspection[] = [
      makePage({ pageNumber: 1, cleanedText: bmProseWithKategori }),
      makePage({ pageNumber: 2, cleanedText: indentedClauses, textSpans: clauseSpans }),
    ];

    const result = triagePdfPages(inspections);
    expect(result.flaggedPages).toEqual([]);
  });

  it('ignores narrow decorative banners, tiny crests (< 6%), repeated logos (>= 20%), and minimal divider pages', () => {
    const narrowHorizontalBanner = { key: 'banner_h', signature: 'geo:520x14@36,780', width: 520, height: 14, areaRatio: 0.015 };
    const narrowVerticalRule = { key: 'rule_v', signature: 'geo:10x700@24,60', width: 10, height: 700, areaRatio: 0.014 };
    const smallCrest = { key: 'crest_small', signature: 'geo:130x85@40,740', width: 130, height: 85, areaRatio: 0.022 };
    const repeatedLogo = { key: 'logo_rep', signature: 'geo:280x190@150,600', width: 280, height: 190, areaRatio: 0.11 };
    const largeDiagram = { key: 'diag_p6', signature: 'geo:320x240@120,240', width: 320, height: 240, areaRatio: 0.16 };

    const inspections: PdfPageInspection[] = [
      makePage({ pageNumber: 1, images: [narrowHorizontalBanner, smallCrest, repeatedLogo] }),
      makePage({ pageNumber: 2, images: [narrowVerticalRule, repeatedLogo] }),
      makePage({ pageNumber: 3, cleanedText: 'BAHAGIAN II', images: [smallCrest] }), // minimal divider with tiny crest
      makePage({ pageNumber: 4, cleanedText: 'LAMPIRAN', images: [] }), // minimal divider with no image
      makePage({ pageNumber: 5, images: [] }),
      makePage({ pageNumber: 6, images: [largeDiagram] }),
      makePage({ pageNumber: 7, images: [] }),
      makePage({ pageNumber: 8, images: [] }),
    ];

    // repeatedLogo appears on 2/8 = 25% (>= 20%), so it is ignored; only page 6 has a large unique image.
    const result = triagePdfPages(inspections);
    expect(result.flaggedPages).toEqual([6]);
    expect(result.reasons[6]).toEqual(['large_unique_image']);
  });

  it('prioritizes scanned_or_low_text > garbled_table > large_unique_image and caps at maxPages', () => {
    const garbledText = [
      'Jadual 1: Kadar Bantuan',
      'Kumpulan',
      'Pendapatan',
      'Kadar',
      'Kategori 1',
      '<= RM5,000',
      'RM1,100',
      'Kategori 2',
      '<= RM2,500',
      'RM375',
      'Kategori 3',
      '<= RM1,500',
      'RM600',
    ].join('\n');

    const inspections: PdfPageInspection[] = [
      makePage({ pageNumber: 1, images: [{ key: 'img1', width: 300, height: 260, areaRatio: 0.16 }] }),
      makePage({ pageNumber: 2, cleanedText: garbledText }),
      makePage({ pageNumber: 3, cleanedText: 'Low text 40 chars here for scan', images: [{ key: 's3', width: 500, height: 700, areaRatio: 0.7 }] }),
      makePage({ pageNumber: 4, images: [{ key: 'img4', width: 450, height: 450, areaRatio: 0.4 }] }),
      makePage({ pageNumber: 5, cleanedText: 'Scan', images: [{ key: 's5', width: 500, height: 700, areaRatio: 0.7 }] }),
    ];

    const triage = triagePdfPages(inspections);
    expect(triage.flaggedPages).toEqual([1, 2, 3, 4, 5]);
    // Page 5 (4 visible chars) > Page 3 (26 visible chars) > Page 2 (garbled_table) > Page 4 (0.40) > Page 1 (0.16)
    expect(triage.priorities[5]!).toBeGreaterThan(triage.priorities[3]!);
    expect(triage.priorities[3]!).toBeGreaterThan(triage.priorities[2]!);
    expect(triage.priorities[2]!).toBeGreaterThan(triage.priorities[4]!);
    expect(triage.priorities[4]!).toBeGreaterThan(triage.priorities[1]!);

    const capped = prioritizeVisionPages(inspections, triage, 3);
    expect(capped.selectedPages).toEqual([2, 3, 5]); // sorted ascending
    expect(capped.skippedPages).toEqual([1, 4]); // sorted ascending
  });
});
