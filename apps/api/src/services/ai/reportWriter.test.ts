import type { ConverseCommandInput, ConverseCommandOutput } from '@aws-sdk/client-bedrock-runtime';
import { DEFAULT_MICROSIM_COUNT, MICROSIM_CAVEAT, type ImpactDelta, type PopulationImpact } from '@civic/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config/env.js';
import { setSendForTests } from '../bedrockService.js';
import { writeReport, type ReportFacts } from './reportWriter.js';

/** Builds a Converse reply whose only content is one tool call with the given input. */
function reply(input: unknown): ConverseCommandOutput {
  return {
    output: { message: { role: 'assistant', content: [{ toolUse: { toolUseId: 't-1', name: 'tool', input: input as never } }] } },
    stopReason: 'tool_use', usage: { inputTokens: 1000, outputTokens: 200, totalTokens: 1200 }, metrics: { latencyMs: 5 }, $metadata: {},
  };
}

/** Reads the system and user prompt text out of a Converse input. */
function promptsOf(input: ConverseCommandInput): { system: string; prompt: string } {
  return { system: input.system?.[0]?.text ?? '', prompt: input.messages?.[0]?.content?.[0]?.text ?? '' };
}

const facts: ReportFacts = {
  versions: [{ number: 1, confirmed: true, changes: [], clausesChanged: [] }],
  evidence: { version: 1, citizensTested: 7, outcomes: { 'Can claim': 2, Blocked: 2, 'Not covered by this policy': 2, Unknown: 1 } },
  coverage: { situations: 12, tested: 9, notTested: 1, couldNotMeasure: 2 },
  clausesNotTested: ['Clause 12 has no rule a computer can check.'],
  issues: [{ id: 'CZ-001', title: 'No way to complete acknowledge without the app', clauseId: '10', severity: 'Critical', status: 'Open', peopleAffected: 2 }],
  retests: [],
  dataSources: ['DOSM table hies_state_percentile (2024)'],
  approvals: ['Confirmed the reading of version 1'],
  limits: ['Every test citizen is synthetic and has a made-up name.'],
};
const TEXT = {
  summary: '  Fasal 10 menyekat 2 daripada 7 warganegara ujian dalam versi 1 (CZ-001).  ',
  recommendations: ['  Tambah saluran kaunter bagi Fasal 10 untuk menyelesaikan isu CZ-001.  ', ' '],
};

describe('writeReport', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { setSendForTests(); vi.restoreAllMocks(); });

  it('asks the reasoning model with 2000 max tokens and trims the text', async () => {
    const send = vi.fn().mockResolvedValue(reply(TEXT));
    setSendForTests(send);
    const r = await writeReport(facts);
    expect(r).toMatchObject({
      ok: true,
      data: {
        data: {
          summary: 'Fasal 10 menyekat 2 daripada 7 warganegara ujian dalam versi 1 (CZ-001).',
          recommendations: ['Tambah saluran kaunter bagi Fasal 10 untuk menyelesaikan isu CZ-001.'],
        },
        call: { purpose: 'impact report' },
      },
    });
    const sent = send.mock.calls[0]?.[0] as ConverseCommandInput;
    expect(sent.modelId).toBe(config.models.reasoning);
    expect(sent.inferenceConfig).toEqual({ maxTokens: 2000 });
  });

  it('sends the facts as JSON in English, with the app\'s own outcome words, and says the AI never decides an outcome', async () => {
    const english = { summary: 'Clause 10 blocks 2 of 7 test citizens in version 1 (CZ-001).', recommendations: ['Add a counter to Clause 10 to fix CZ-001.'] };
    const send = vi.fn().mockResolvedValue(reply(english));
    setSendForTests(send);
    expect(await writeReport(facts)).toMatchObject({ ok: true, data: { data: english } });
    const { system, prompt } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toMatch(/never decide/i);
    expect(system).toMatch(/never invent a number/i);
    expect(system).toContain('an impact report on a government aid policy');
    expect(system).not.toContain('household cash-aid');
    expect(system).toContain('An exclusion the policy itself states');
    expect(system).toMatch(/never recommend investigating, confirming or justifying it/);
    expect(system).toContain('formal English');
    expect(system).toContain('"Not covered by this policy" (never "ineligible")');
    expect(system).not.toContain('Bahasa Melayu');
    expect(prompt).toContain(JSON.stringify(facts, null, 2));
    expect(prompt).toContain('in formal English');
    expect(prompt).not.toContain('Bahasa Melayu');
  });

  it('tells the writer to call an issue critical or new only as the facts do, and never to deny what got worse', async () => {
    const send = vi.fn().mockResolvedValue(reply(TEXT));
    setSendForTests(send);
    await writeReport(facts);
    const { system } = promptsOf(send.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toContain('Call an issue critical only when its severity in the facts is "Critical"');
    expect(system).toContain('Call an issue new only when its status in the facts is "New"');
    expect(system).toContain("Never write that nothing got worse or that there were no regressions when a retest's gotWorse lists");
  });

  it('asks again when the AI calls a Medium issue critical', async () => {
    const withMedium: ReportFacts = {
      ...facts,
      issues: [...facts.issues, { id: 'CZ-005', title: 'Clause 5 deadline is unclear', clauseId: '5', severity: 'Medium', status: 'Open', peopleAffected: 1 }],
    };
    const fair = { summary: 'The critical issue CZ-001 and the Medium issue CZ-005 remain open.', recommendations: [] };
    const send = vi.fn()
      .mockResolvedValueOnce(reply({ summary: 'CZ-005 on Clause 5 is critical.', recommendations: [] }))
      .mockResolvedValueOnce(reply(fair));
    setSendForTests(send);
    expect(await writeReport(withMedium)).toMatchObject({ ok: true, data: { data: fair } });
    expect(promptsOf(send.mock.calls[1]?.[0] as ConverseCommandInput).prompt).toContain('These issues are not Critical in the facts: CZ-005.');
  });

  it('refuses an empty summary, and still reports the billed call', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ summary: '  ', recommendations: ['Do something.'] })));
    const onSpend = vi.fn();
    const r = await writeReport(facts, onSpend);
    expect(r).toEqual({ ok: false, error: "The AI didn't write a summary. Please try again.", kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(1);
    expect(onSpend.mock.calls[0]?.[0]).toMatchObject({ purpose: 'impact report', inputTokens: 1000, output: { failed: 'invalid_output' } });
  });

  it('accepts Bahasa Melayu text with only numbers, issue IDs, and clause numbers found in the facts', async () => {
    const text = {
      summary: 'Ujian versi 1 merangkumi 7 warganegara ujian: 2 Boleh menuntut, 2 Disekat, 2 Tidak diliputi dasar ini, dan 1 Tidak diketahui. Isu CZ-001 pada Fasal 10 masih terbuka manakala 1 situasi belum diuji.',
      recommendations: ['Semak Fasal 10 bagi isu CZ-001 dan capai 1 situasi yang belum diuji.'],
    };
    setSendForTests(vi.fn().mockResolvedValue(reply(text)));
    expect(await writeReport(facts)).toMatchObject({ ok: true, data: { data: text } });
  });

  it('asks again when the AI writes a number that is not in the facts, naming it', async () => {
    const send = vi.fn()
      .mockResolvedValueOnce(reply({ summary: 'Kira-kira 40% daripada 4,670 isi rumah disekat.', recommendations: [] }))
      .mockResolvedValueOnce(reply(TEXT));
    setSendForTests(send);
    const r = await writeReport(facts);
    expect(r).toMatchObject({
      ok: true,
      data: { data: { summary: 'Fasal 10 menyekat 2 daripada 7 warganegara ujian dalam versi 1 (CZ-001).' }, call: { inputTokens: 2000 } },
    });
    const { prompt } = promptsOf(send.mock.calls[1]?.[0] as ConverseCommandInput);
    expect(prompt).toContain('These numbers are not in the facts: 40, 4, 670.');
  });

  it('refuses a foreign number twice, and still reports both billed attempts', async () => {
    setSendForTests(vi.fn().mockResolvedValue(reply({ summary: 'Clause 10 blocks 2 people.', recommendations: ['Check the 99 others.'] })));
    const onSpend = vi.fn();
    const r = await writeReport(facts, onSpend);
    expect(r).toEqual({ ok: false, error: 'The AI answer did not match the expected format.', kind: 'invalid_output' });
    expect(onSpend).toHaveBeenCalledTimes(2);
  });

  it('accepts Bahasa Melayu text citing real stateIndicators figures while still rejecting foreign numbers', async () => {
    const factsWithIndicators: ReportFacts = {
      ...facts,
      stateIndicators: [
        {
          state: 'Sarawak',
          domain: 'income_poverty',
          label: 'Absolute poverty rate',
          value: '8.4%',
          year: 2024,
          source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state',
        },
        {
          state: 'Sarawak',
          domain: 'healthcare',
          label: 'Hospital beds per 10,000 population',
          value: '17.6',
          year: 2023,
          source: 'https://open.dosm.gov.my/data-catalogue/hospital_beds',
        },
      ],
    };
    const validText = {
      summary: 'Ujian versi 1 merangkumi 7 warganegara ujian dengan 2 Disekat oleh Fasal 10 (CZ-001). Di Sarawak, kadar kemiskinan mutlak ialah 8.4% pada tahun 2024 dan katil hospital ialah 17.6 pada tahun 2023.',
      recommendations: ['Semak Fasal 10 bagi isu CZ-001 untuk isi rumah terjejas.'],
    };
    setSendForTests(vi.fn().mockResolvedValue(reply(validText)));
    expect(await writeReport(factsWithIndicators)).toMatchObject({ ok: true, data: { data: validText } });

    const sendForeign = vi.fn()
      .mockResolvedValueOnce(reply({ summary: 'Kadar kemiskinan Sarawak ialah 99.9% pada tahun 2024.', recommendations: [] }))
      .mockResolvedValueOnce(reply(validText));
    setSendForTests(sendForeign);
    const retried = await writeReport(factsWithIndicators);
    expect(retried).toMatchObject({ ok: true, data: { data: validText } });
    const { prompt } = promptsOf(sendForeign.mock.calls[1]?.[0] as ConverseCommandInput);
    expect(prompt).toContain('These numbers are not in the facts: 99.');
  });

  it('accepts Bahasa Melayu text citing populationImpact and impactDelta figures while rejecting fabricated numbers', async () => {
    const populationImpact: PopulationImpact = {
      sampleSize: 100,
      totalHouseholds: 682400,
      statesIncluded: ['SWK'],
      overall: {
        eligible: { pct: 62.5, households: 426500, sampleCount: 62 },
        blocked: { pct: 25.0, households: 170600, sampleCount: 25 },
        notCovered: { pct: 10.0, households: 68240, sampleCount: 10 },
        unclear: { pct: 2.5, households: 17060, sampleCount: 3 },
      },
      byState: [
        {
          state: 'SWK',
          stateName: 'Sarawak',
          totalHouseholds: 682400,
          sampleSize: 100,
          outcomes: {
            eligible: { pct: 62.5, households: 426500, sampleCount: 62 },
            blocked: { pct: 25.0, households: 170600, sampleCount: 25 },
            notCovered: { pct: 10.0, households: 68240, sampleCount: 10 },
            unclear: { pct: 2.5, households: 17060, sampleCount: 3 },
          },
        },
      ],
      vulnerableGroups: [
        {
          key: 'hardcore_poverty',
          label: 'Hardcore Poverty',
          labelBm: 'Miskin Tegar',
          sampleSize: 15,
          projectedHouseholds: 102360,
          outcomes: {
            eligible: { pct: 80.0, households: 81888, sampleCount: 12 },
            blocked: { pct: 20.0, households: 20472, sampleCount: 3 },
            notCovered: { pct: 0, households: 0, sampleCount: 0 },
            unclear: { pct: 0, households: 0, sampleCount: 0 },
          },
        },
        {
          key: 'senior',
          label: 'Senior Citizens (60+)',
          labelBm: 'Warga Emas',
          sampleSize: 20,
          projectedHouseholds: 136480,
          outcomes: {
            eligible: { pct: 70.0, households: 95536, sampleCount: 14 },
            blocked: { pct: 30.0, households: 40944, sampleCount: 6 },
            notCovered: { pct: 0, households: 0, sampleCount: 0 },
            unclear: { pct: 0, households: 0, sampleCount: 0 },
          },
        },
      ],
      dataYear: 2024,
    };
    const impactDelta: ImpactDelta = {
      fromVersion: 1,
      toVersion: 2,
      eligibleHouseholdsDelta: 68240,
      eligiblePctDelta: 10.0,
      blockedHouseholdsDelta: -68240,
      blockedPctDelta: -10.0,
      notCoveredHouseholdsDelta: 0,
      notCoveredPctDelta: 0,
      unclearHouseholdsDelta: 0,
      unclearPctDelta: 0,
      byStateDelta: [
        { state: 'SWK', stateName: 'Sarawak', eligibleHouseholdsDelta: 68240, blockedHouseholdsDelta: -68240 },
      ],
    };
    const factsWithImpact: ReportFacts = { ...facts, populationImpact, impactDelta };

    const validText = {
      summary: 'Di Sarawak, 426500 isi rumah (62.5%) Boleh menuntut manakala 170600 isi rumah (25%) Disekat oleh Fasal 10 (CZ-001). Bagi kumpulan Miskin Tegar, 81888 isi rumah (80%) Boleh menuntut dan bagi Warga Emas, 40944 isi rumah (30%) Disekat. Perubahan versi 1 ke versi 2 meningkatkan isi rumah Boleh menuntut sebanyak 68240 (10%).',
      recommendations: ['Selesaikan isu CZ-001 pada Fasal 10 untuk membantu 40944 isi rumah Warga Emas yang Disekat.'],
    };
    // Once every number is checked against the facts, long numbers gain thousands commas for reading.
    const shownText = {
      summary: 'Di Sarawak, 426,500 isi rumah (62.5%) Boleh menuntut manakala 170,600 isi rumah (25%) Disekat oleh Fasal 10 (CZ-001). Bagi kumpulan Miskin Tegar, 81,888 isi rumah (80%) Boleh menuntut dan bagi Warga Emas, 40,944 isi rumah (30%) Disekat. Perubahan versi 1 ke versi 2 meningkatkan isi rumah Boleh menuntut sebanyak 68,240 (10%).',
      recommendations: ['Selesaikan isu CZ-001 pada Fasal 10 untuk membantu 40,944 isi rumah Warga Emas yang Disekat.'],
    };
    const sendValid = vi.fn().mockResolvedValue(reply(validText));
    setSendForTests(sendValid);
    const res = await writeReport(factsWithImpact);
    expect(res).toMatchObject({ ok: true, data: { data: shownText } });

    const { system, prompt } = promptsOf(sendValid.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toContain("vulnerable-group impacts by each group's label");
    expect(system).toContain('before-and-after comparison of the policy change');
    expect(prompt).toContain('"totalHouseholds": 682400');
    expect(prompt).toContain('"labelBm": "Miskin Tegar"');
    expect(prompt).toContain('"eligibleHouseholdsDelta": 68240');

    const sendForeign = vi.fn()
      .mockResolvedValueOnce(reply({ summary: 'Sebanyak 999888 isi rumah di Sarawak terjejas.', recommendations: [] }))
      .mockResolvedValueOnce(reply(validText));
    setSendForTests(sendForeign);
    const retried = await writeReport(factsWithImpact);
    expect(retried).toMatchObject({ ok: true, data: { data: shownText } });
    const { prompt: retryPrompt } = promptsOf(sendForeign.mock.calls[1]?.[0] as ConverseCommandInput);
    expect(retryPrompt).toContain('These numbers are not in the facts: 999888.');
  });

  it('accepts Bahasa Melayu text citing 10000-profile statistical microsimulation and methodological caveat while rejecting foreign numbers', async () => {
    const microsimImpact: PopulationImpact = {
      sampleSize: DEFAULT_MICROSIM_COUNT,
      totalHouseholds: 682400,
      statesIncluded: ['SWK'],
      method: 'statistical_microsimulation',
      caveat: MICROSIM_CAVEAT,
      overall: {
        eligible: { pct: 62.5, households: 426500, sampleCount: 6250 },
        blocked: { pct: 25.0, households: 170600, sampleCount: 2500 },
        notCovered: { pct: 10.0, households: 68240, sampleCount: 1000 },
        unclear: { pct: 2.5, households: 17060, sampleCount: 250 },
      },
      byState: [
        {
          state: 'SWK',
          stateName: 'Sarawak',
          totalHouseholds: 682400,
          sampleSize: DEFAULT_MICROSIM_COUNT,
          outcomes: {
            eligible: { pct: 62.5, households: 426500, sampleCount: 6250 },
            blocked: { pct: 25.0, households: 170600, sampleCount: 2500 },
            notCovered: { pct: 10.0, households: 68240, sampleCount: 1000 },
            unclear: { pct: 2.5, households: 17060, sampleCount: 250 },
          },
        },
      ],
      vulnerableGroups: [],
      dataYear: 2024,
    };
    const microsimFacts: ReportFacts = {
      ...facts,
      populationImpact: microsimImpact,
      limits: [...facts.limits, MICROSIM_CAVEAT],
    };
    const validMicrosimText = {
      summary: 'Melalui mikrosimulasi statistik ke atas 10000 profil sintetik OpenDOSM, dianggarkan 426500 isi rumah (62.5%) Boleh menuntut manakala 170600 isi rumah (25%) Disekat pada Fasal 10 (CZ-001); anggapan tertakluk kepada model populasi sintetik OpenDOSM.',
      recommendations: ['Selesaikan isu CZ-001 pada Fasal 10 bagi membantu 170600 isi rumah yang Disekat.'],
    };
    const shownMicrosimText = {
      summary: 'Melalui mikrosimulasi statistik ke atas 10,000 profil sintetik OpenDOSM, dianggarkan 426,500 isi rumah (62.5%) Boleh menuntut manakala 170,600 isi rumah (25%) Disekat pada Fasal 10 (CZ-001); anggapan tertakluk kepada model populasi sintetik OpenDOSM.',
      recommendations: ['Selesaikan isu CZ-001 pada Fasal 10 bagi membantu 170,600 isi rumah yang Disekat.'],
    };
    const sendValid = vi.fn().mockResolvedValue(reply(validMicrosimText));
    setSendForTests(sendValid);
    const res = await writeReport(microsimFacts);
    expect(res).toMatchObject({ ok: true, data: { data: shownMicrosimText } });

    const { system, prompt } = promptsOf(sendValid.mock.calls[0]?.[0] as ConverseCommandInput);
    expect(system).toContain('statistical microsimulation of populationImpact.sampleSize modelled profiles');
    expect(system).toContain('include the methodological caveat from populationImpact.caveat');
    expect(prompt).toContain('"sampleSize": 10000');
    expect(prompt).toContain('"method": "statistical_microsimulation"');
    expect(prompt).toContain(MICROSIM_CAVEAT);

    const sendForeign = vi.fn()
      .mockResolvedValueOnce(reply({ summary: 'Mikrosimulasi ke atas 25000 profil menunjukkan kesan besar.', recommendations: [] }))
      .mockResolvedValueOnce(reply(validMicrosimText));
    setSendForTests(sendForeign);
    const retried = await writeReport(microsimFacts);
    expect(retried).toMatchObject({ ok: true, data: { data: shownMicrosimText } });
    const { prompt: retryPrompt } = promptsOf(sendForeign.mock.calls[1]?.[0] as ConverseCommandInput);
    expect(retryPrompt).toContain('These numbers are not in the facts: 25000.');
  });

  it('fails with the error kind when the call fails', async () => {
    vi.useFakeTimers();
    try {
      setSendForTests(vi.fn().mockRejectedValue(Object.assign(new Error('slow down'), { name: 'ThrottlingException' })));
      const pending = writeReport(facts);
      await vi.runAllTimersAsync();
      expect(await pending).toMatchObject({ ok: false, kind: 'throttled' });
    } finally {
      vi.useRealTimers();
    }
  });
});
