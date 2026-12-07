import { describe, expect, it } from 'vitest';
import {
  cleanExtractedPages,
  extractImagesFromOperatorList,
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
    ];

    const inspections: PdfPageInspection[] = [
      makePage({ pageNumber: 1 }),
      makePage({ pageNumber: 2, cleanedText: garbledJadual }),
      makePage({ pageNumber: 3, cleanedText: cleanPipeTable }),
      makePage({ pageNumber: 4, cleanedText: 'Lampiran A: Ringkasan Kategori Penerima Bantuan\nIsi Rumah RM5000 RM1100\nBujang RM2500 RM375\nWarga Emas RM5000 RM600', textSpans: spans }),
    ];

    const result = triagePdfPages(inspections);
    expect(result.flaggedPages).toEqual([2, 4]);
    expect(result.reasons[2]).toEqual(['garbled_table']);
    expect(result.reasons[4]).toEqual(['garbled_table']);
  });
});
