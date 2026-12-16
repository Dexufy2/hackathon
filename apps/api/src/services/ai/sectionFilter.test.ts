import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { estimateClauseTokens, type AiCall, type Clause } from '@civic/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config/env.js';
import { setSendForTests } from '../bedrockService.js';
import { filterRelevantClauses, groupClausesIntoSections } from './sectionFilter.js';

vi.mock('../spendLedger.js', () => ({
  spentSoFar: vi.fn(async () => ({ ok: true, data: 0 })),
  recordSpend: vi.fn(async (usd: number) => ({ ok: true, data: usd })),
}));

/** Builds a Converse tool reply returning skipSectionIds. */
function filterReply(skipSectionIds: string[]): ConverseCommandOutput {
  return {
    output: {
      message: {
        role: 'assistant',
        content: [{ toolUse: { toolUseId: 't-1', name: 'select_sections_to_skip', input: { skipSectionIds } as never } }],
      },
    },
    stopReason: 'tool_use',
    usage: { inputTokens: 1800, outputTokens: 120, totalTokens: 1920 },
    metrics: { latencyMs: 12 },
    $metadata: {},
  };
}

/** Builds a realistic long bilingual policy (> 15 clauses AND > 3000 tokens) mixing boilerplate and substantive sections. */
function buildLongBmPolicy(): Clause[] {
  const adminFiller =
    'Kerajaan negeri komited memperkukuh kesejahteraan sosial serta pembangunan mampan di seluruh bahagian dan daerah untuk manfaat masyarakat umum secara menyeluruh. '.repeat(8);
  const clauses: Clause[] = [
    // S1: Kata Aluan (boilerplate)
    { id: '1.1', page: 1, heading: 'Bahagian I: Kata Aluan', text: `1.1 Kata Aluan Menteri Besar. ${adminFiller}` },
    { id: '1.2', page: 1, text: `1.2 Prakata Ketua Setiausaha. ${adminFiller}` },
    // S2: Latar Belakang (boilerplate)
    { id: '2.1', page: 2, heading: 'Bahagian II: Latar Belakang', text: `2.1 Latar belakang sejarah inisiatif kebajikan negeri sejak tahun 2020. ${adminFiller}` },
    { id: '2.2', page: 2, text: `2.2 Pembangunan pelaksanaan peringkat bahagian dan daerah. ${adminFiller}` },
    // S3: Objektif, Visi & Misi (boilerplate)
    { id: '3.1', page: 3, heading: 'Bahagian III: Objektif, Visi dan Misi', text: `3.1 Objektif utama garis panduan ini adalah menyelaras penyampaian perkhidmatan awam. ${adminFiller}` },
    { id: '3.2', page: 3, text: `3.2 Visi dan misi jabatan adalah ke arah perkhidmatan cemerlang dan berintegriti. ${adminFiller}` },
    // S4: Carta Organisasi & Tadbir Urus (boilerplate)
    { id: '4.1', page: 4, heading: 'Bahagian IV: Carta Organisasi dan Tadbir Urus', text: `4.1 Carta organisasi jawatankuasa pemandu dan urus setia induk. ${adminFiller}` },
    { id: '4.2', page: 4, text: `4.2 Mesyuarat jawatankuasa tadbir urus diadakan setiap suku tahun. ${adminFiller}` },
    // S5: Tafsiran / Definitions (MUST KEEP)
    { id: '5.1', page: 5, heading: 'Bahagian V: Tafsiran', text: '5.1 Tafsiran: "Isi rumah" bermaksud pasangan suami isteri atau ibu bapa tunggal yang tinggal bersama.' },
    { id: '5.2', page: 5, text: '5.2 "Pemohon" bermaksud warganegara Malaysia yang bermastautin tetap di Sarawak.' },
    // S6: Syarat Kelayakan (MUST KEEP)
    { id: '6.1', page: 6, heading: 'Bahagian VI: Syarat Kelayakan', text: '6.1 Pendapatan kasar bulanan isi rumah tidak melebihi RM5,000 sebulan.' },
    { id: '6.2', page: 6, text: '6.2 Pemohon bujang berumur 21 tahun ke atas dengan pendapatan RM2,500 ke bawah layak memohon.' },
    // S7: Jadual Kadar Bantuan with Markdown pipe table (MUST KEEP)
    {
      id: 'Jadual 1',
      page: 7,
      text: 'Jadual 1: Kadar Bantuan\n| Kategori | Had Pendapatan | Jumlah |\n| --- | --- | --- |\n| Isi Rumah | <= RM5,000 | RM1,100 |\n| Warga Emas | <= RM5,000 | RM550 |',
    },
    // S8: Pengecualian & Rayuan & Tarikh Tutup (MUST KEEP)
    { id: '7.1', page: 8, heading: 'Bahagian VII: Pengecualian dan Rayuan', text: '7.1 Pengecualian: Penerima yang bukan warganegara tidak diliputi dasar ini.' },
    { id: '7.2', page: 8, text: '7.2 Rayuan hendaklah dikemukakan sebelum tarikh tutup permohonan pada 30 Jun 2026.' },
    // S9: Penghargaan & Penutup (boilerplate)
    { id: '8.1', page: 9, heading: 'Bahagian VIII: Penghargaan dan Penutup', text: `8.1 Penghargaan kepada semua agensi yang menyumbang kepada penerbitan garis panduan ini. ${adminFiller}` },
    { id: '8.2', page: 9, text: `8.2 Penutup: Semoga garis panduan ini menjadi rujukan berguna. ${adminFiller}` },
    // S10: Blank Borang Permohonan template (boilerplate with empty blanks, no RM amounts)
    {
      id: 'Lampiran A',
      page: 10,
      text: 'Lampiran A: Borang Permohonan\nNama Pemohon: _________________________\nNo. Kad Pengenalan: ____________________\nPendapatan Bulanan: ____________________\nTandatangan: __________________________',
    },
  ];
  return clauses;
}

describe('filterRelevantClauses', () => {
  afterEach(() => { setSendForTests(); });

  it('bypasses immediately with zero Bedrock calls when clauses.length <= 15', async () => {
    const send = vi.fn();
    setSendForTests(send);
    const shortLongText = Array.from({ length: 15 }, (_, i) => ({
      id: `${i + 1}`,
      page: i + 1,
      text: `${i + 1}. Kata Aluan dan latar belakang program. ${'Teks pengenalan umum. '.repeat(60)}`,
    }));

    const result = await filterRelevantClauses(shortLongText, 'SKAS 2026');
    expect(result).toEqual({ kept: shortLongText, skipped: [], usedAi: false });
    expect(send).not.toHaveBeenCalled();
  });

  it('bypasses immediately with zero Bedrock calls when total estimated tokens <= 3000', async () => {
    const send = vi.fn();
    setSendForTests(send);
    const manyShortClauses: Clause[] = Array.from({ length: 20 }, (_, i) => ({
      id: `${i + 1}`,
      page: 1,
      text: `${i + 1}. Short boilerplate line ${i + 1}.`,
    }));
    const totalTokens = manyShortClauses.reduce((sum, c) => sum + estimateClauseTokens(c), 0);
    expect(totalTokens).toBeLessThanOrEqual(3000);

    const result = await filterRelevantClauses(manyShortClauses, 'Short Policy');
    expect(result).toEqual({ kept: manyShortClauses, skipped: [], usedAi: false });
    expect(send).not.toHaveBeenCalled();
  });

  it('skips BM/EN boilerplate sections via a single Haiku 4.5 call while keeping substantive sections in order', async () => {
    const clauses = buildLongBmPolicy();
    const sections = groupClausesIntoSections(clauses);
    // S1 (Kata Aluan), S2 (Latar Belakang), S3 (Objektif/Visi/Misi), S4 (Carta Organisasi/Tadbir Urus),
    // S9 (Penghargaan/Penutup), S10 (blank Borang Permohonan)
    const boilerplateIds = sections
      .filter((s) => !s.mustKeep)
      .map((s) => s.sectionId);
    expect(boilerplateIds).toEqual(['S1', 'S2', 'S3', 'S4', 'S9', 'S10']);

    const send = vi.fn().mockResolvedValue(filterReply(boilerplateIds));
    setSendForTests(send);

    const result = await filterRelevantClauses(clauses, 'Garis Panduan SKAS 2026');

    expect(send).toHaveBeenCalledTimes(1);
    const input = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(input.modelId).toBe(config.models.fast);
    expect(input.inferenceConfig).toEqual({ maxTokens: 1500 });

    expect(result.usedAi).toBe(true);
    expect(result.call?.purpose).toBe('section relevance filter');
    expect(result.call?.modelId).toBe(config.models.fast);
    expect(result.kept.map((c) => c.id)).toEqual(['5.1', '5.2', '6.1', '6.2', 'Jadual 1', '7.1', '7.2']);
    expect(result.skipped.map((c) => c.id)).toEqual([
      '1.1', '1.2', '2.1', '2.2', '3.1', '3.2', '4.1', '4.2', '8.1', '8.2', 'Lampiran A',
    ]);
  });

  it('deterministically retains definitions, Markdown tables, and eligibility/appeal/deadline sections even if Haiku tries to skip them', async () => {
    const clauses = buildLongBmPolicy();
    const sections = groupClausesIntoSections(clauses);
    const allSectionIds = sections.map((s) => s.sectionId);

    // Adversarial Haiku response trying to skip EVERY section including Tafsiran, Kelayakan, Jadual 1, Pengecualian/Rayuan
    const send = vi.fn().mockResolvedValue(filterReply(allSectionIds));
    setSendForTests(send);

    const result = await filterRelevantClauses(clauses, 'Garis Panduan SKAS 2026');

    expect(result.usedAi).toBe(true);
    // Deterministic guardrails MUST preserve S5 (Tafsiran), S6 (Kelayakan/RM5,000), S7 (Jadual 1 pipe table), S8 (Pengecualian/Rayuan/Tarikh Tutup)
    expect(result.kept.map((c) => c.id)).toEqual(['5.1', '5.2', '6.1', '6.2', 'Jadual 1', '7.1', '7.2']);
  });

  it('retains English definitions, eligibility, household income, appeal, and deadline sections against Haiku skips', async () => {
    const filler = 'This administrative foreword discusses organisational vision and governance history. '.repeat(14);
    const clauses: Clause[] = [
      ...Array.from({ length: 12 }, (_, i) => ({
        id: `1.${i + 1}`,
        page: 1,
        heading: i === 0 ? 'Part I: Foreword and Background' : undefined,
        text: `1.${i + 1} ${filler}`,
      })),
      { id: '2.1', page: 2, heading: 'Part II: Definitions', text: '2.1 Definitions: Household means persons sharing living expenses.' },
      { id: '3.1', page: 3, heading: 'Part III: Eligibility', text: '3.1 Eligibility requires household income not exceeding RM5,000.' },
      { id: '4.1', page: 4, heading: 'Part IV: Appeal', text: '4.1 An appeal must be filed before the deadline.' },
      { id: '5.1', page: 5, heading: 'Part V: Acknowledgements', text: `5.1 Acknowledgements and closing remarks. ${filler}` },
    ];

    const sections = groupClausesIntoSections(clauses);
    const send = vi.fn().mockResolvedValue(filterReply(sections.map((s) => s.sectionId)));
    setSendForTests(send);

    const result = await filterRelevantClauses(clauses, 'English Aid Policy');
    expect(result.usedAi).toBe(true);
    expect(result.kept.map((c) => c.id)).toEqual(['2.1', '3.1', '4.1']);
    expect(result.skipped.map((c) => c.id)).toContain('1.1');
    expect(result.skipped.map((c) => c.id)).toContain('5.1');
  });

  it('fails safe by keeping all clauses when Haiku fails or throws, and still logs billed attempts via onSpend', async () => {
    const clauses = buildLongBmPolicy();
    const onSpend = vi.fn<(call: AiCall) => void>();

    // Case 1: Bedrock throttling error
    vi.useFakeTimers();
    let throttled;
    try {
      setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('throttled'), { name: 'ThrottlingException' })));
      const pending = filterRelevantClauses(clauses, 'Garis Panduan SKAS 2026', onSpend);
      await vi.runAllTimersAsync();
      throttled = await pending;
    } finally {
      vi.useRealTimers();
    }
    expect(throttled).toEqual({ kept: clauses, skipped: [], usedAi: false });

    // Case 2: Invalid tool output (billed twice via retry, reported through onSpend)
    setSendForTests(vi.fn().mockResolvedValue({
      output: {
        message: {
          role: 'assistant',
          content: [{ toolUse: { toolUseId: 't-1', name: 'select_sections_to_skip', input: { skipSectionIds: 'invalid' } as never } }],
        },
      },
      stopReason: 'tool_use',
      usage: { inputTokens: 1500, outputTokens: 50, totalTokens: 1550 },
      metrics: { latencyMs: 5 },
      $metadata: {},
    }));
    const malformed = await filterRelevantClauses(clauses, 'Garis Panduan SKAS 2026', onSpend);
    expect(malformed).toEqual({ kept: clauses, skipped: [], usedAi: false });
    expect(onSpend).toHaveBeenCalledTimes(2);
  });

  it('fails safe by keeping all clauses when every section is boilerplate and Haiku tries to skip all of them', async () => {
    const filler = 'Kata aluan, objektif umum, visi, misi, carta organisasi dan penghargaan tanpa peraturan. '.repeat(12);
    const allBoilerplate: Clause[] = Array.from({ length: 16 }, (_, i) => ({
      id: `${i + 1}`,
      page: i + 1,
      text: `${i + 1}. Pengenalan Umum ${i + 1}\n${filler}`,
    }));
    const sections = groupClausesIntoSections(allBoilerplate);
    setSendForTests(vi.fn().mockResolvedValue(filterReply(sections.map((s) => s.sectionId))));

    const result = await filterRelevantClauses(allBoilerplate, 'Administrative Brochure');
    expect(result.usedAi).toBe(true);
    expect(result.call).toBeDefined();
    expect(result.kept).toEqual(allBoilerplate);
    expect(result.skipped).toEqual([]);
  });
});
