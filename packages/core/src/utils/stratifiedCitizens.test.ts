import { describe, expect, it } from 'vitest';
import { CitizenSchema, FactKeySchema } from '../types/citizen.js';
import type { StateCode } from '../types/citizen.js';
import type { DataPack, PercentileBin, StateData } from '../types/dataPack.js';
import { readChoice, readNumber } from './factReader.js';
import { pickName, pickNameForSex } from './malaysianNames.js';
import { allocateStateCounts, generateStratifiedCitizens } from './stratifiedCitizens.js';

function makePercentileBins(baseMin: number, step: number): PercentileBin[] {
  const bins: PercentileBin[] = [];
  for (let p = 1; p <= 100; p += 1) {
    const min = Math.round(baseMin + (p - 1) * step);
    const max = p === 100 ? null : Math.round(baseMin + p * step - 1);
    bins.push({ p, min, max });
  }
  return bins;
}

function makeState(over: {
  code: StateCode;
  name: string;
  region: 'west' | 'east';
  households: number;
  internetPct: number;
  hardcorePct: number;
  absolutePct: number;
  expMean?: number;
  baseMin?: number;
  step?: number;
  seniorSharePct?: number;
  femaleSharePct?: number;
  citizenSharePct?: number;
  participationRatePct?: number;
  femaleParticipationRatePct?: number;
  unemploymentRatePct?: number;
  dominantSector?: 'Services' | 'Manufacturing' | 'Mining';
  omitOptionalDomains?: boolean;
}): StateData {
  const economy = over.dominantSector === 'Manufacturing'
    ? { servicesPct: 35, manufacturingPct: 50, agriculturePct: 8, constructionPct: 5, miningPct: 2 }
    : over.dominantSector === 'Mining'
      ? { servicesPct: 28, manufacturingPct: 22, agriculturePct: 10, constructionPct: 5, miningPct: 35 }
      : { servicesPct: 62, manufacturingPct: 20, agriculturePct: 8, constructionPct: 6, miningPct: 4 };

  const base: StateData = {
    code: over.code,
    name: over.name,
    region: over.region,
    incomeYear: 2024,
    incomePercentiles: makePercentileBins(over.baseMin ?? 800, over.step ?? 200),
    households: { year: 2024, count: over.households },
    sources: ['https://open.dosm.gov.my/data-catalogue/hies_state_percentile (2024)'],
  };

  if (over.omitOptionalDomains) {
    return base;
  }

  return {
    ...base,
    internetAccessPct: { year: 2025, value: over.internetPct },
    domains: {
      income: {
        year: 2024,
        source: 'https://open.dosm.gov.my/data-catalogue/hies_state',
        meanMonthlyRm: 7500,
        medianMonthlyRm: 6000,
        expenditureMeanMonthlyRm: over.expMean ?? 4800,
        gini: 0.36,
      },
      poverty: {
        year: 2024,
        source: 'https://open.dosm.gov.my/data-catalogue/hh_poverty_state',
        absolutePct: over.absolutePct,
        hardcorePct: over.hardcorePct,
        relativePct: 14.0,
      },
      inflation: {
        year: 2026,
        date: '2026-10-01',
        source: 'https://open.dosm.gov.my/data-catalogue/cpi_state_inflation',
        overallYoyPct: 1.9,
        foodYoyPct: 2.6,
        housingYoyPct: 1.5,
        healthYoyPct: 1.4,
        transportYoyPct: 3.1,
      },
      demographics: {
        year: 2023,
        source: 'https://open.dosm.gov.my/data-catalogue/population_state',
        totalPopulation: over.households * 3.5,
        youthSharePct: 25.0,
        workingAgeSharePct: 63.0,
        seniorSharePct: over.seniorSharePct ?? 12.0,
        femaleSharePct: over.femaleSharePct ?? 48.0,
        citizenSharePct: over.citizenSharePct ?? 90.0,
      },
      labour: {
        year: 2025,
        source: 'https://open.dosm.gov.my/data-catalogue/lfs_state_sex',
        participationRatePct: over.participationRatePct ?? 70.0,
        unemploymentRatePct: over.unemploymentRatePct ?? 4.0,
        employed: 1000000,
        unemployed: 40000,
        outsideLabourForce: 450000,
        femaleParticipationRatePct: over.femaleParticipationRatePct ?? 55.0,
      },
      education: {
        year: 2025,
        source: 'https://open.dosm.gov.my/data-catalogue/completion_school_state',
        primaryCompletionPct: 99.0,
        lowerSecondaryCompletionPct: 97.0,
        upperSecondaryCompletionPct: 94.5,
      },
      hospitalBeds: {
        year: 2024,
        source: 'https://open.dosm.gov.my/data-catalogue/hospital_beds',
        totalBeds: 4000,
        bedsPer10kPop: 16.5,
      },
      healthcareStaff: {
        year: 2022,
        source: 'https://open.dosm.gov.my/data-catalogue/healthcare_staff',
        totalStaff: 18000,
        doctors: 5000,
        nurses: 10000,
        staffPer10kPop: 52.3,
      },
      economy: {
        year: 2025,
        source: 'https://open.dosm.gov.my/data-catalogue/gdp_state_real_supply',
        realGdpRmMillion: 150000,
        ...economy,
      },
    },
  };
}

function build16StateDataPack(): DataPack {
  const states: StateData[] = [
    makeState({ code: 'JHR', name: 'Johor', region: 'west', households: 1130600, internetPct: 99.0, hardcorePct: 1, absolutePct: 3 }),
    makeState({ code: 'KDH', name: 'Kedah', region: 'west', households: 565900, internetPct: 96.7, hardcorePct: 1, absolutePct: 8 }),
    makeState({ code: 'KTN', name: 'Kelantan', region: 'west', households: 390500, internetPct: 95.4, hardcorePct: 2, absolutePct: 12 }),
    makeState({ code: 'MLK', name: 'Melaka', region: 'west', households: 303600, internetPct: 97.3, hardcorePct: 0, absolutePct: 3 }),
    makeState({ code: 'NSN', name: 'Negeri Sembilan', region: 'west', households: 353200, internetPct: 97.0, hardcorePct: 0, absolutePct: 4 }),
    makeState({ code: 'PHG', name: 'Pahang', region: 'west', households: 442400, internetPct: 96.1, hardcorePct: 1, absolutePct: 6 }),
    makeState({ code: 'PRK', name: 'Perak', region: 'west', households: 718500, internetPct: 96.1, hardcorePct: 1, absolutePct: 7, seniorSharePct: 15 }),
    makeState({ code: 'PLS', name: 'Perlis', region: 'west', households: 94900, internetPct: 96.9, hardcorePct: 0, absolutePct: 4 }),
    makeState({ code: 'PNG', name: 'Pulau Pinang', region: 'west', households: 545100, internetPct: 99.7, hardcorePct: 0, absolutePct: 2, dominantSector: 'Manufacturing' }),
    makeState({ code: 'SBH', name: 'Sabah', region: 'east', households: 806300, internetPct: 82.0, hardcorePct: 4, absolutePct: 18, citizenSharePct: 74, unemploymentRatePct: 7.2 }),
    makeState({ code: 'SWK', name: 'Sarawak', region: 'east', households: 656300, internetPct: 88.0, hardcorePct: 2, absolutePct: 9, dominantSector: 'Mining' }),
    makeState({ code: 'SGR', name: 'Selangor', region: 'west', households: 2073199, internetPct: 99.6, hardcorePct: 0, absolutePct: 1 }),
    makeState({ code: 'TRG', name: 'Terengganu', region: 'west', households: 315500, internetPct: 95.4, hardcorePct: 1, absolutePct: 6 }),
    makeState({ code: 'KUL', name: 'W.P. Kuala Lumpur', region: 'west', households: 647100, internetPct: 100.0, hardcorePct: 0, absolutePct: 1 }),
    makeState({ code: 'LBN', name: 'W.P. Labuan', region: 'east', households: 26700, internetPct: 99.8, hardcorePct: 0, absolutePct: 2 }),
    makeState({ code: 'PJY', name: 'W.P. Putrajaya', region: 'west', households: 34800, internetPct: 100.0, hardcorePct: 0, absolutePct: 1 }),
  ];

  return {
    builtAt: '2026-12-07T00:00:00.000Z',
    national: {
      code: 'MY',
      name: 'Malaysia',
      incomeYear: 2024,
      incomePercentiles: makePercentileBins(900, 220),
      households: { year: 2024, count: 9104599 },
      internetAccessPct: { year: 2025, value: 97.1 },
      sources: ['https://open.dosm.gov.my/data-catalogue/hies_malaysia_percentile (2024)'],
    },
    states,
  };
}

describe('pickNameForSex', () => {
  it('returns gender-matched names while preserving pickName unchanged', () => {
    expect(pickName(0)).toEqual({ name: 'Nur Aisyah binti Hamzah', gender: 'f' });
    for (let seed = -5; seed < 25; seed += 1) {
      expect(pickNameForSex(seed, 'female').gender).toBe('f');
      expect(pickNameForSex(seed, 'male').gender).toBe('m');
    }
    expect(pickNameForSex(Number.NaN, 'female').gender).toBe('f');
    expect(pickNameForSex(Number.POSITIVE_INFINITY, 'male').gender).toBe('m');
  });
});

describe('allocateStateCounts', () => {
  it('allocates proportionally via Hamilton largest-remainder with >= 1 guarantee across all 16 states', () => {
    const pack = build16StateDataPack();
    const counts = allocateStateCounts(pack.states, 100);

    expect(counts.size).toBe(16);
    let total = 0;
    for (const state of pack.states) {
      const n = counts.get(state.code) ?? 0;
      expect(n).toBeGreaterThanOrEqual(1);
      total += n;
    }
    expect(total).toBe(100);

    // Selangor (~22.8% of households) gets the largest share; tiny territories (LBN, PJY, PLS) still get >= 1.
    expect(counts.get('SGR')!).toBeGreaterThanOrEqual(20);
    expect(counts.get('SGR')!).toBeLessThanOrEqual(24);
    expect(counts.get('JHR')!).toBeGreaterThanOrEqual(11);
    expect(counts.get('LBN')).toBe(1);
    expect(counts.get('PJY')).toBe(1);
    expect(counts.get('PLS')).toBe(1);
  });

  it('handles exact 1-per-state count, count < states.length, and zero count', () => {
    const pack = build16StateDataPack();
    const sixteen = allocateStateCounts(pack.states, 16);
    expect([...sixteen.values()].every(v => v === 1)).toBe(true);

    const five = allocateStateCounts(pack.states, 5);
    expect([...five.values()].reduce((a, b) => a + b, 0)).toBe(5);
    expect(five.get('SGR')!).toBeGreaterThanOrEqual(1);

    const zero = allocateStateCounts(pack.states, 0);
    expect([...zero.values()].every(v => v === 0)).toBe(true);
  });
});

describe('generateStratifiedCitizens', () => {
  it('is strictly deterministic for identical seeds and varies for different seeds', () => {
    const pack = build16StateDataPack();
    const allCodes = pack.states.map(s => s.code);

    const runA1 = generateStratifiedCitizens({ dataPack: pack, states: allCodes, seed: 'proj-alpha', version: 1 });
    const runA2 = generateStratifiedCitizens({ dataPack: pack, states: allCodes, seed: 'proj-alpha', version: 1 });
    const runB = generateStratifiedCitizens({ dataPack: pack, states: allCodes, seed: 'proj-beta', version: 1 });

    expect(runA1).toHaveLength(100);
    expect(runA1).toEqual(runA2);
    expect(runA1).not.toEqual(runB);
    expect(runA1.every(c => CitizenSchema.safeParse(c).success)).toBe(true);
    expect(runA1.every(c => c.origin === 'stratified' && c.round === 1 && c.createdInVersion === 1)).toBe(true);
  });

  it('uses state-scoped idPrefix for single state and CZ for multi-state', () => {
    const pack = build16StateDataPack();
    const single = generateStratifiedCitizens({ dataPack: pack, states: ['SBH'], seed: 42, version: 1 });
    const multi = generateStratifiedCitizens({ dataPack: pack, states: ['SBH', 'SWK'], seed: 42, version: 1 });

    expect(single[0]?.id).toBe('CZ-SBH-0001');
    expect(single[99]?.id).toBe('CZ-SBH-0100');
    expect(multi[0]?.id).toBe('CZ-0001');
    expect(multi[99]?.id).toBe('CZ-0100');
  });

  it('populates all 7 OpenDOSM domains, poverty rules, expenditure check, stateContext, and provenance accurately', () => {
    const pack = build16StateDataPack();
    const sabah = pack.states.find(s => s.code === 'SBH')!;
    const citizens = generateStratifiedCitizens({ dataPack: pack, states: ['SBH'], seed: 'sabah-audit', version: 2, count: 100 });

    expect(citizens).toHaveLength(100);

    // Every citizen carries all 10 canonical FactKeys with strict data vs assumed provenance.
    const expectedKeys = FactKeySchema.options;
    const assumedKeys = new Set(['householdType', 'eligibleChildren', 'onRecipientList', 'counterReachable', 'hasHelper', 'actsOnDay']);

    for (const citizen of citizens) {
      expect(citizen.facts.map(f => f.key)).toEqual(expectedKeys);
      const byKey = new Map(citizen.facts.map(f => [f.key, f]));
      expect(byKey.get('state')?.source).toBe('data');
      expect(byKey.get('householdIncome')?.source).toBe('data');
      expect(byKey.get('householdIncome')?.evidenceRef).toBe('hies_state_percentile (2024)');
      expect(byKey.get('age')?.source).toBe('data');
      expect(byKey.get('age')?.evidenceRef).toBe('population_state (2023)');
      expect(byKey.get('appAccess')?.source).toBe('data');
      expect(byKey.get('appAccess')?.evidenceRef).toBe('hh_access_internet (2025)');

      for (const key of assumedKeys) {
        expect(byKey.get(key as typeof expectedKeys[number])?.source).toBe('assumed');
      }

      const profile = citizen.profile!;
      expect(profile).toBeDefined();

      // Income inside percentile bin (and safe upper bound for p100 where max === null).
      const income = readNumber(citizen, 'householdIncome') as number;
      const bin = sabah.incomePercentiles.find(b => b.p === profile.incomePercentile)!;
      expect(income).toBeGreaterThanOrEqual(bin.min);
      if (bin.max !== null) {
        expect(income).toBeLessThanOrEqual(bin.max);
      } else {
        expect(Number.isFinite(income)).toBe(true);
        expect(income).toBeLessThanOrEqual(bin.min * 1.5);
      }

      // Expenditure flag matches hies_state.expenditureMeanMonthlyRm.
      expect(profile.belowMeanExpenditure).toBe(income < sabah.domains!.income!.expenditureMeanMonthlyRm);

      // Poverty status matches hardcorePct / absolutePct exactly.
      if (profile.incomePercentile <= sabah.domains!.poverty!.hardcorePct) {
        expect(profile.povertyStatus).toBe('hardcore');
      } else if (profile.incomePercentile <= sabah.domains!.poverty!.absolutePct) {
        expect(profile.povertyStatus).toBe('absolute');
      } else {
        expect(profile.povertyStatus).toBe('none');
      }

      // Age aligns with ageBand.
      const age = readNumber(citizen, 'age') as number;
      if (profile.ageBand === 'youth') expect(age >= 18 && age <= 29).toBe(true);
      if (profile.ageBand === 'working_age') expect(age >= 30 && age <= 59).toBe(true);
      if (profile.ageBand === 'senior') expect(age >= 60 && age <= 84).toBe(true);

      // appAccess fact aligns with profile.hasInternet.
      const appAccess = readChoice(citizen, 'appAccess', ['usable', 'not_usable']);
      expect(appAccess).toBe(profile.hasInternet ? 'usable' : 'not_usable');

      // Macro stateContext populated from inflation, education, healthcare, economy.
      expect(profile.stateContext).toEqual({
        inflationYoyPct: 1.9,
        foodInflationYoyPct: 2.6,
        upperSecondaryCompletionPct: 94.5,
        hospitalBedsPer10k: 16.5,
        healthcareStaffPer10k: 52.3,
        dominantSector: 'Services',
      });
    }

    // Check dominantSector for Manufacturing (PNG) and Mining (SWK).
    const pngOne = generateStratifiedCitizens({ dataPack: pack, states: ['PNG'], seed: 's', version: 1, count: 1 })[0]!;
    const swkOne = generateStratifiedCitizens({ dataPack: pack, states: ['SWK'], seed: 's', version: 1, count: 1 })[0]!;
    expect(pngOne.profile?.stateContext?.dominantSector).toBe('Manufacturing');
    expect(swkOne.profile?.stateContext?.dominantSector).toBe('Mining');

    // Demographics alignment on n = 100 for Sabah (female 48%, citizen 74%, senior 12%).
    const femaleCount = citizens.filter(c => c.profile?.sex === 'female').length;
    const citizenCount = citizens.filter(c => c.profile?.citizenship === 'citizen').length;
    const seniorCount = citizens.filter(c => c.profile?.ageBand === 'senior').length;
    expect(femaleCount).toBeGreaterThanOrEqual(47);
    expect(femaleCount).toBeLessThanOrEqual(49);
    expect(citizenCount).toBeGreaterThanOrEqual(73);
    expect(citizenCount).toBeLessThanOrEqual(75);
    expect(seniorCount).toBeGreaterThanOrEqual(11);
    expect(seniorCount).toBeLessThanOrEqual(13);

    // Labour conditioning: seniors are much more likely outside_labour_force than working_age.
    const seniors = citizens.filter(c => c.profile?.ageBand === 'senior');
    const workingAge = citizens.filter(c => c.profile?.ageBand === 'working_age');
    const seniorOlfRate = seniors.filter(c => c.profile?.employmentStatus === 'outside_labour_force').length / seniors.length;
    const workingOlfRate = workingAge.filter(c => c.profile?.employmentStatus === 'outside_labour_force').length / workingAge.length;
    expect(seniorOlfRate).toBeGreaterThan(0.6);
    expect(seniorOlfRate).toBeGreaterThan(workingOlfRate + 0.3);

    // Digital access: preserves state internetAccessPct (82%) closely, while hardcore poverty & seniors have lower access.
    const onlineCount = citizens.filter(c => c.profile?.hasInternet).length;
    expect(onlineCount).toBeGreaterThanOrEqual(81);
    expect(onlineCount).toBeLessThanOrEqual(83);

    const vulnerable = citizens.filter(c => c.profile?.povertyStatus === 'hardcore' || c.profile?.ageBand === 'senior');
    const workingNonPoor = citizens.filter(c => c.profile?.povertyStatus === 'none' && c.profile?.ageBand === 'working_age');
    const vulnerableOnlineRate = vulnerable.filter(c => c.profile?.hasInternet).length / vulnerable.length;
    const baselineOnlineRate = workingNonPoor.filter(c => c.profile?.hasInternet).length / workingNonPoor.length;
    expect(vulnerableOnlineRate).toBeLessThan(baselineOnlineRate);
  });

  it('falls back to assumed provenance cleanly when optional domains and internetAccessPct are absent', () => {
    const minimalState = makeState({
      code: 'KDH',
      name: 'Kedah',
      region: 'west',
      households: 565900,
      internetPct: 95,
      hardcorePct: 0,
      absolutePct: 0,
      omitOptionalDomains: true,
    });
    const pack: DataPack = {
      builtAt: '2026-12-07T00:00:00.000Z',
      national: build16StateDataPack().national,
      states: [minimalState],
    };
    const citizens = generateStratifiedCitizens({ dataPack: pack, states: ['KDH'], seed: 'minimal', version: 1, count: 10 });
    expect(citizens).toHaveLength(10);
    for (const citizen of citizens) {
      const byKey = new Map(citizen.facts.map(f => [f.key, f]));
      expect(byKey.get('householdIncome')?.source).toBe('data');
      expect(byKey.get('age')?.source).toBe('assumed');
      expect(byKey.get('age')?.evidenceRef).toBeUndefined();
      expect(byKey.get('appAccess')?.source).toBe('assumed');
      expect(byKey.get('appAccess')?.evidenceRef).toBeUndefined();
      expect(citizen.profile?.stateContext).toBeUndefined();
    }
  });

  it('lightweight mode preserves identical facts and core profile fields while omitting names, stories, stateContext, and provenance', () => {
    const pack = build16StateDataPack();
    const allCodes = pack.states.map(s => s.code);
    const full = generateStratifiedCitizens({ dataPack: pack, states: allCodes, seed: 'lw-parity', version: 1, count: 100 });
    const light = generateStratifiedCitizens({ dataPack: pack, states: allCodes, seed: 'lw-parity', version: 1, count: 100, lightweight: true });

    expect(light).toHaveLength(100);
    for (let i = 0; i < full.length; i += 1) {
      const f = full[i]!;
      const l = light[i]!;
      expect(CitizenSchema.safeParse(l).success).toBe(true);
      expect(l.id).toBe(f.id);
      expect(l.name).toBe('');
      expect(l.story).toBe('');
      expect(l.facts).toEqual(f.facts);
      expect(l.profile?.stateContext).toBeUndefined();
      expect(l.profile?.provenance).toBeUndefined();
      expect(l.profile).toEqual({
        sex: f.profile!.sex,
        citizenship: f.profile!.citizenship,
        ageBand: f.profile!.ageBand,
        employmentStatus: f.profile!.employmentStatus,
        povertyStatus: f.profile!.povertyStatus,
        belowMeanExpenditure: f.profile!.belowMeanExpenditure,
        hasInternet: f.profile!.hasInternet,
        incomePercentile: f.profile!.incomePercentile,
      });
    }
  });
});
