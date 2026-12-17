import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PopulationImpact, ReportLanguage } from '@civic/core';
import { reportWords, reportWordsMs } from '@constants/copy';
import { reportExactMs } from '@constants/reportTextMs';
import type { ReportSection } from '@domain/reports';
import { ReportScreen, type ReportView } from './ReportScreen';
import { toMalay } from './reportTranslate';

// The Bahasa Malaysia report: the same sections from the API, shown with Bahasa Malaysia headings, labels and captions.
// Its figures must be the English report's figures, one for one.

const SUMMARY = 'The policy reaches 1,234 households; CZ-001 still blocks 4 test citizens under Clause 10.';

/** The nine sections as the API writes them for a tested, retested project, in its own English words. */
const SECTIONS: ReportSection[] = [
  { title: 'Summary', aiWritten: true, body: SUMMARY, list: ['Add a counter route to Clause 10 (CZ-001).'] },
  {
    title: 'Policy and versions', aiWritten: false,
    body: 'budi-madani.pdf has 2 versions. Version 2 is the latest confirmed reading.',
    table: {
      columns: ['Version', 'Confirmed', 'What the change does', 'Clauses changed', 'Wording', 'Your note'],
      rows: [
        ['Version 1', '5 Dec 2026, 08:00', 'The uploaded policy', '—', 'From the PDF', '—'],
        ['Version 2', '6 Dec 2026, 09:30', 'Add another way to complete a step; Change who qualifies', '4, 10', 'Suggested by AI', 'Counters open on Saturdays.'],
      ],
    },
  },
  {
    title: 'Who was tested', aiWritten: false, body: 'We tested 48 citizens on version 2. They live in Sabah, Sarawak.',
    list: [
      'Data source: DOSM table hies_state_percentile (2024)',
      'Projected Malaysian households (2,345,600 total, DOSM 2024, modelled from 10,000 synthetic profiles): 1,489,300 (63.5%) Can claim, 512,000 (21.8%) Blocked, 300,100 (12.8%) Not covered by this policy, 44,200 (1.9%) Unknown.',
      'Population estimates are modelled from 10,000 OpenDOSM synthetic profiles and are conditional on the synthetic population model.',
    ],
    table: {
      columns: ['Test citizens', 'Can claim', 'Blocked', 'Not covered by this policy', 'Unknown', 'Total'],
      rows: [['OpenDOSM-grounded simulated citizens', '30', '10', '6', '2', '48'], ['Everyone', '30', '10', '6', '2', '48']],
    },
  },
  {
    title: 'Issues by severity', aiWritten: false, body: '3 issues: 1 critical, 1 medium, 1 low. 1 is fixed.',
    table: {
      columns: ['Issue', 'Severity', 'Clause', 'What happens', 'Status', 'People affected'],
      rows: [
        ['CZ-001', 'Critical', 'Clause 10', 'No way to acknowledge without the app', 'Open', '4'],
        ['CZ-003', 'Medium', 'Clause 10', "Clause 10 can't decide this case (Needs your judgement)", 'New', '2'],
        ['CZ-002', 'Low', 'Clause 4', 'Clause 4 wording is unclear', 'Fixed', '0'],
      ],
    },
  },
  {
    title: 'Examples', aiWritten: false,
    body: 'One test person for each of the most severe open issues, described by code from their facts. The rules engine gave each outcome on version 2.',
    table: {
      columns: ['Issue', 'Test person', 'About them', 'Outcome', 'Clause'],
      rows: [['CZ-001', 'H3', "Can't use the app; Can't reach a counter", 'Blocked', 'Clause 10']],
    },
  },
  {
    title: 'Changes and retest results', aiWritten: false,
    body: 'Each change was retested by replaying every test citizen on the old and the new version, with no AI.',
    list: [
      'V1 to V2: CZ-003 got worse; 2 test citizens lost their claim; an estimated 12,400 more households now face a barrier.',
      'V1 to V2: 1 marked as intended, 0 asked to undo, 2 waiting for your decision.',
      'Projected household delta (V1 to V2): +8,100 (+0.4 pp) Can claim, -12,400 (-0.5 pp) Blocked, 0 (0 pp) Not covered by this policy, +4,300 (+0.2 pp) Unknown.',
    ],
    table: {
      columns: ['Change', 'Fixed', 'Still blocked', 'Side effect of your change', 'Intended change', 'Can still claim', 'No change', 'Other change', 'New issues'],
      rows: [['V1 to V2', '3', '1', '2', '1', '30', '9', '2', '1']],
    },
  },
  {
    title: 'What we did not test', aiWritten: false,
    body: 'Test citizens reached 46 of 52 situations. 3 more situations could not be measured, because nobody knows whether those people can use the app.',
    list: ["Someone who earns exactly the limit and can't reach a counter.", 'Someone who lives in Sabah and acts after the deadline.', 'Clause 12 has no rule a computer can check.'],
  },
  {
    title: 'Limits of the evidence', aiWritten: false, body: 'Read the results with these limits in mind.',
    list: [
      'Every test citizen is synthetic, with a made-up name. None of them is a real person.',
      'DOSM income figures come in percentile bins, so every share of households is approximate.',
      'A fact nobody knows is marked Unknown and counted. It is never guessed.',
    ],
  },
  {
    title: 'Sign-off record', aiWritten: false, body: 'Every confirmation and decision you made, oldest first.',
    table: { columns: ['When', 'What'], rows: [['5 Dec 2026, 08:00', 'Confirmed the reading of version 1'], ['7 Dec 2026, 10:15', 'Marked CZ-002 as fixed']] },
  },
];

const IMPACT: PopulationImpact = {
  sampleSize: 10_000, totalHouseholds: 2_345_600, statesIncluded: ['SBH', 'SWK'], dataYear: 2024, method: 'statistical_microsimulation',
  overall: {
    eligible: { pct: 63.5, households: 1_489_300, sampleCount: 6350 },
    blocked: { pct: 21.8, households: 512_000, sampleCount: 2180 },
    notCovered: { pct: 12.8, households: 300_100, sampleCount: 1280 },
    unclear: { pct: 1.9, households: 44_200, sampleCount: 190 },
  },
  byState: [],
  vulnerableGroups: [],
};

const REPORT: ReportView = { sections: SECTIONS, writtenAt: '2026-12-06T06:02:00.000Z', stale: false, populationImpact: IMPACT };

/** Renders the report in one language and gives the A4 sheet. */
function renderSheet(language: ReportLanguage): HTMLElement {
  const { container, unmount } = render(<ReportScreen report={REPORT} projectName="BUDI MADANI 2026" versionNumber={2} language={language} />);
  const sheet = container.querySelector<HTMLElement>('[data-report-sheet]');
  if (!sheet) throw new Error('No report sheet');
  const copy = sheet.cloneNode(true) as HTMLElement;
  unmount();
  return copy;
}

/** Every figure on the sheet, in order: each run of digits, with its commas, decimal point and sign. */
function figuresOf(sheet: HTMLElement): string[] {
  return (sheet.textContent ?? '').match(/[+-]?\d[\d,.]*/g) ?? [];
}

describe('the Bahasa Malaysia report', () => {
  it('shows every figure of the English report, one for one and in the same order', () => {
    const english = figuresOf(renderSheet('en'));
    const malay = figuresOf(renderSheet('ms'));
    expect(english.length).toBeGreaterThan(80);
    expect(malay).toEqual(english);
  });

  it('puts every heading, column name and fixed caption in Bahasa Malaysia', () => {
    const sheet = renderSheet('ms');
    expect(sheet).toHaveAttribute('lang', 'ms');
    expect(within(sheet).getByRole('heading', { level: 2 })).toHaveTextContent('Laporan Impak Dasar: BUDI MADANI 2026');
    const headings = within(sheet).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(headings).toEqual([
      '1 Ringkasan', '2 Dasar dan versi', '3 Siapa yang diuji', '4 Isu mengikut tahap keterukan', '5 Contoh',
      '6 Perubahan dan keputusan ujian semula', '7 Perkara yang tidak diuji', '8 Had bukti', '9 Rekod pengesahan',
    ]);
    const columns = within(sheet).getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(columns).toEqual(expect.arrayContaining(['Versi', 'Disahkan', 'Isu', 'Tahap keterukan', 'Fasal', 'Disekat', 'Boleh menuntut', 'Jumlah', 'Tarikh dan masa']));
    for (const english of ['Who was tested', 'Severity', 'People affected', 'Can claim', 'Blocked', 'Everyone', 'Read the results with these limits in mind.']) {
      expect(sheet.textContent).not.toContain(english);
    }
    expect(sheet.textContent).toContain('Kami menguji 48 rakyat pada versi 2.');
    expect(sheet.textContent).toContain('3 isu: 1 kritikal, 1 sederhana, 1 rendah. 1 telah dibaiki.');
    expect(sheet.textContent).toContain('Seseorang yang berpendapatan tepat pada had dan tidak dapat ke kaunter.');
    expect(sheet.textContent).toContain('Mengesahkan bacaan versi 1');
    expect(sheet.textContent).toContain('5 Dis 2026, 08:00');
    expect(within(sheet).getByRole('heading', { level: 4 })).toHaveTextContent('10,000 isi rumah (anggaran statistik)');
    expect(sheet.textContent).toContain('Daripada data');
    expect(sheet.textContent).not.toContain('From data');
  });

  it('marks the AI summary in Bahasa Malaysia and prints the Bahasa Malaysia "AI may be wrong" line', () => {
    render(<ReportScreen report={REPORT} projectName="BUDI MADANI 2026" language="ms" onLanguageChange={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'Dicadangkan oleh AI' })).toHaveTextContent(SUMMARY);
    expect(screen.getByText(reportWordsMs.aiPrintLine)).toHaveClass('report-print-only');
    expect(reportWordsMs.aiPrintLine).toMatch(/mungkin salah/);
    expect(screen.getByText('Jawapan ditulis oleh AI dan mungkin salah. Semak fasal dalam dasar asal.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Simpan sebagai PDF' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Kandungan laporan' })).toBeInTheDocument();
  });

  it('keeps the English report exactly as it was', () => {
    render(<ReportScreen report={REPORT} projectName="BUDI MADANI 2026" />);
    expect(screen.getByRole('heading', { level: 2, name: 'Impact report for BUDI MADANI 2026' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Suggested by AI' })).toBeInTheDocument();
    expect(screen.getByText(reportWords.aiPrintLine)).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Ringkasan|Disekat|Laporan/);
  });

  it('offers English and Bahasa Malaysia, each named in its own language, and says which the officer picks', async () => {
    const onLanguageChange = vi.fn();
    const user = userEvent.setup();
    render(<ReportScreen report={REPORT} projectName="BUDI MADANI 2026" onLanguageChange={onLanguageChange} />);
    const group = screen.getByRole('radiogroup', { name: 'Report language' });
    expect(within(group).getByRole('radio', { name: 'English' })).toBeChecked();
    const malay = within(group).getByRole('radio', { name: 'Bahasa Malaysia' });
    expect(malay.closest('label')).toHaveAttribute('lang', 'ms');
    await user.click(malay);
    expect(onLanguageChange).toHaveBeenCalledWith('ms');
  });

  it('never tells the officer that writing the summary costs tokens, credits or money', () => {
    const shown = Object.values(reportWordsMs).filter((value): value is string => typeof value === 'string');
    for (const line of shown) expect(line).not.toMatch(/token|kredit|kos|credit|cost/i);
  });
});

describe('toMalay', () => {
  it.each([
    ['Version 12', 'Versi 12'],
    ['Clause 4.2', 'Fasal 4.2'],
    ['Test citizens reached 46 of 52 situations.', 'Rakyat ujian merangkumi 46 daripada 52 situasi.'],
    ['V2 to V3: nothing got worse.', 'V2 kepada V3: tiada yang menjadi lebih teruk.'],
    ['V1 to V2: up to an estimated 1,200 more households now face a barrier, if they qualify.', 'V1 kepada V2: sehingga anggaran 1,200 lagi isi rumah kini menghadapi halangan, jika mereka layak.'],
    ['1 issue: 1 critical, 0 medium, 0 low. 0 are fixed.', '1 isu: 1 kritikal, 0 sederhana, 0 rendah. 0 telah dibaiki.'],
    ['Data source: Your own list of 1,200 people', 'Sumber data: Senarai anda sendiri yang mengandungi 1,200 orang'],
    ['Clause 9 requires something the data can\'t check, so it was not tested: proof of income', 'Fasal 9 memerlukan sesuatu yang tidak dapat disemak oleh data, maka ia tidak diuji: proof of income'],
    ['12 Sept 2026, 08:00', '12 Sep 2026, 08:00'],
  ])('puts "%s" in Bahasa Malaysia', (english, malay) => {
    expect(toMalay(english)).toBe(malay);
  });

  it('leaves the policy\'s own words, such as an issue title, as they are', () => {
    expect(toMalay('No way to acknowledge without the app')).toBe('No way to acknowledge without the app');
  });

  it('uses Malaysian, not Indonesian, words for the report', () => {
    const malay = Object.values(reportExactMs).join(' ');
    expect(malay).not.toMatch(/\b(pemerintah|kebijakan|rumah tangga|bisa|aplikasinya)\b/i);
    expect(malay).toContain('Rakyat ujian');
    expect(malay).toContain('Ringkasan');
  });
});
