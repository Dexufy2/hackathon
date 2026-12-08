import type {
  AgeBand,
  Citizen,
  CitizenProfile,
  CitizenStateContext,
  EmploymentStatus,
  Fact,
  HouseholdType,
  PovertyStatus,
  StateCode,
} from '../types/citizen.js';
import type { DataPack, EconomyStats, PercentileBin, PovertyStats, StateData } from '../types/dataPack.js';
import { pickNameForSex } from './malaysianNames.js';

// Pure, deterministic, seeded OpenDOSM stratified citizen generator.
// Draws 100 (or `count`) synthetic citizens proportionally across selected Malaysian states
// using all 7 OpenDOSM domains (income/expenditure, poverty, demographics, labour, digital access,
// plus state context from inflation, education, healthcare, and economy). Strictly independent
// of policy rules so V1 vs V2 re-tests evaluate the exact same population.

export interface StratifiedOptions {
  dataPack: DataPack;
  states: StateCode[];
  seed: string | number;
  version: number;
  count?: number;
  round?: number;
  idPrefix?: string;
  lightweight?: boolean;
}

const DEFAULT_COUNT = 100;
const DEFAULT_ROUND = 1;
const DEFAULT_YOUTH_SHARE = 0.25;
const DEFAULT_WORKING_SHARE = 0.63;
const DEFAULT_SENIOR_SHARE = 0.12;
const DEFAULT_FEMALE_SHARE = 0.485;
const DEFAULT_CITIZEN_SHARE = 0.91;
const DEFAULT_PARTICIPATION_RATE = 0.7;
const DEFAULT_FEMALE_PARTICIPATION_RATE = 0.56;
const DEFAULT_UNEMPLOYMENT_RATE = 0.032;
const DEFAULT_INTERNET_PCT = 94;
const DEFAULT_EXPENDITURE_MEAN_RM = 5000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/** FNV-1a 32-bit hash to turn any string/number seed into an unsigned 32-bit integer. */
function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic Mulberry32 PRNG returning floats in [0, 1). */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** In-place deterministic Fisher-Yates shuffle. */
function shuffle<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

/**
 * Unbiased systematic categorical sampling of `n` slots across weighted categories.
 * Guarantees each category count is floor(n * p_k) or ceil(n * p_k) with exact expectation n * p_k,
 * then shuffles slots deterministically.
 */
function sampleCategorical<T>(n: number, entries: readonly { value: T; weight: number }[], rng: () => number): T[] {
  if (n <= 0 || entries.length === 0) return [];
  const totalWeight = entries.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0);
  if (totalWeight <= 0) return Array.from({ length: n }, () => entries[0]!.value);

  const boundaries: { value: T; upper: number }[] = [];
  let cumulative = 0;
  for (const entry of entries) {
    cumulative += (Math.max(0, entry.weight) / totalWeight) * n;
    boundaries.push({ value: entry.value, upper: cumulative });
  }
  if (boundaries.length > 0) boundaries[boundaries.length - 1]!.upper = n;

  const offset = rng();
  const result: T[] = [];
  let cursor = 0;
  for (let i = 0; i < n; i += 1) {
    const pos = i + offset;
    while (cursor < boundaries.length - 1 && pos >= boundaries[cursor]!.upper) {
      cursor += 1;
    }
    result.push(boundaries[cursor]!.value);
  }
  return shuffle(result, rng);
}

/** Allocates `count` citizens proportionally to `households.count` via largest-remainder (Hamilton) method. */
export function allocateStateCounts(states: StateData[], count: number): Map<StateCode, number> {
  const unique: StateData[] = [];
  const seen = new Set<StateCode>();
  for (const state of states) {
    if (!seen.has(state.code)) {
      seen.add(state.code);
      unique.push(state);
    }
  }

  const result = new Map<StateCode, number>();
  if (unique.length === 0) return result;

  const target = Math.max(0, Math.floor(count));
  if (target === 0) {
    for (const state of unique) result.set(state.code, 0);
    return result;
  }

  const knownCounts = unique
    .map(state => state.households?.count)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0);
  const fallbackWeight = knownCounts.length > 0
    ? knownCounts.reduce((sum, value) => sum + value, 0) / knownCounts.length
    : 1;

  const weights = unique.map(state => {
    const raw = state.households?.count;
    return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : fallbackWeight;
  });
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);

  const quotas = weights.map(weight => (weight / totalWeight) * target);
  const guaranteeOne = unique.length <= target;
  const allocs = quotas.map(quota => (guaranteeOne ? Math.max(1, Math.floor(quota)) : Math.floor(quota)));

  let assigned = allocs.reduce((sum, value) => sum + value, 0);

  while (assigned < target) {
    let bestIndex = 0;
    let bestRemainder = -Infinity;
    for (let i = 0; i < unique.length; i += 1) {
      const remainder = quotas[i]! - allocs[i]!;
      const better = remainder > bestRemainder + 1e-12
        || (Math.abs(remainder - bestRemainder) <= 1e-12 && weights[i]! > weights[bestIndex]!)
        || (Math.abs(remainder - bestRemainder) <= 1e-12 && weights[i]! === weights[bestIndex]! && unique[i]!.code < unique[bestIndex]!.code);
      if (better) {
        bestIndex = i;
        bestRemainder = remainder;
      }
    }
    allocs[bestIndex] = allocs[bestIndex]! + 1;
    assigned += 1;
  }

  while (assigned > target) {
    let trimIndex = -1;
    let lowestDeficit = Infinity;
    for (let i = 0; i < unique.length; i += 1) {
      if (allocs[i]! <= 1) continue;
      const deficit = quotas[i]! - allocs[i]!;
      const better = trimIndex === -1
        || deficit < lowestDeficit - 1e-12
        || (Math.abs(deficit - lowestDeficit) <= 1e-12 && weights[i]! < weights[trimIndex]!)
        || (Math.abs(deficit - lowestDeficit) <= 1e-12 && weights[i]! === weights[trimIndex]! && unique[i]!.code > unique[trimIndex]!.code);
      if (better) {
        trimIndex = i;
        lowestDeficit = deficit;
      }
    }
    if (trimIndex === -1) break;
    allocs[trimIndex] = allocs[trimIndex]! - 1;
    assigned -= 1;
  }

  for (let i = 0; i < unique.length; i += 1) {
    result.set(unique[i]!.code, allocs[i]!);
  }
  return result;
}

interface PercentileLookupEntry {
  min: number;
  spread: number;
}

/** Precomputes an O(1) 100-slot lookup table mapping percentile 1..100 to its income sampling [min, spread]. */
function buildPercentileLookup(sortedBins: readonly PercentileBin[]): PercentileLookupEntry[] {
  if (sortedBins.length === 0) return [];
  const exactByP = new Map<number, number>();
  for (let i = 0; i < sortedBins.length; i += 1) {
    const p = sortedBins[i]!.p;
    if (!exactByP.has(p)) exactByP.set(p, i);
  }

  const lookup: PercentileLookupEntry[] = new Array<PercentileLookupEntry>(100);
  for (let percentile = 1; percentile <= 100; percentile += 1) {
    let binIndex = exactByP.get(percentile) ?? -1;
    if (binIndex === -1) {
      binIndex = 0;
      let minDistance = Infinity;
      for (let i = 0; i < sortedBins.length; i += 1) {
        const distance = Math.abs(sortedBins[i]!.p - percentile);
        if (distance < minDistance) {
          minDistance = distance;
          binIndex = i;
        }
      }
    }

    const bin = sortedBins[binIndex]!;
    if (bin.max !== null && bin.max >= bin.min) {
      lookup[percentile - 1] = { min: bin.min, spread: bin.max - bin.min };
    } else {
      // Open-ended top percentile (p100 where max === null): cap safely using previous bin width or 50% of min.
      const prevBin = binIndex > 0 ? sortedBins[binIndex - 1] : undefined;
      const prevWidth = prevBin && prevBin.max !== null ? Math.max(prevBin.max - prevBin.min, 1000) : Math.max(Math.round(bin.min * 0.5), 5000);
      const spread = bin.min > 0 ? Math.min(prevWidth, Math.round(bin.min * 0.5)) : 5000;
      lookup[percentile - 1] = { min: bin.min, spread };
    }
  }
  return lookup;
}

/** Samples an income within the precomputed bin for integer percentile 1..100 in O(1) time. */
function sampleIncomeForPercentile(
  percentile: number,
  lookup: readonly PercentileLookupEntry[],
  fallbackIncome: number,
  rng: () => number,
): number {
  if (lookup.length === 0) return Math.round(fallbackIncome);
  const entry = lookup[percentile - 1]!;
  return Math.round(entry.min + rng() * entry.spread);
}

/** Derives poverty classification strictly from percentile vs OpenDOSM hardcorePct / absolutePct. */
function derivePovertyStatus(percentile: number, poverty: PovertyStats | undefined): PovertyStatus {
  if (!poverty) return 'none';
  if (poverty.hardcorePct > 0 && percentile <= poverty.hardcorePct) return 'hardcore';
  if (poverty.absolutePct > 0 && percentile <= poverty.absolutePct) return 'absolute';
  return 'none';
}

/** Derives the highest-share GDP sector name from state economy stats. */
function dominantSectorOf(economy: EconomyStats | undefined): string | undefined {
  if (!economy) return undefined;
  const sectors: readonly [string, number][] = [
    ['Services', economy.servicesPct],
    ['Manufacturing', economy.manufacturingPct],
    ['Agriculture', economy.agriculturePct],
    ['Construction', economy.constructionPct],
    ['Mining', economy.miningPct],
  ];
  let best = sectors[0]!;
  for (let i = 1; i < sectors.length; i += 1) {
    if (sectors[i]![1] > best[1]) best = sectors[i]!;
  }
  return best[0];
}

/** Builds optional state macro-context from inflation, education, healthcare, and economy domains. */
function buildStateContext(state: StateData): CitizenStateContext | undefined {
  const domains = state.domains;
  if (!domains) return undefined;

  const context: CitizenStateContext = {};
  if (domains.inflation) {
    context.inflationYoyPct = domains.inflation.overallYoyPct;
    context.foodInflationYoyPct = domains.inflation.foodYoyPct;
  }
  if (domains.education) {
    context.upperSecondaryCompletionPct = domains.education.upperSecondaryCompletionPct;
  }
  if (domains.hospitalBeds) {
    context.hospitalBedsPer10k = domains.hospitalBeds.bedsPer10kPop;
  }
  if (domains.healthcareStaff) {
    context.healthcareStaffPer10k = domains.healthcareStaff.staffPer10kPop;
  }
  const sector = dominantSectorOf(domains.economy);
  if (sector) {
    context.dominantSector = sector;
  }

  return Object.keys(context).length > 0 ? context : undefined;
}

/** Adult-normalized age band shares for a state. */
function normalizedAgeShares(state: StateData): { youth: number; working: number; senior: number } {
  const demo = state.domains?.demographics;
  if (!demo) return { youth: DEFAULT_YOUTH_SHARE, working: DEFAULT_WORKING_SHARE, senior: DEFAULT_SENIOR_SHARE };
  const youth = Math.max(0, demo.youthSharePct);
  const working = Math.max(0, demo.workingAgeSharePct);
  const senior = Math.max(0, demo.seniorSharePct);
  const total = youth + working + senior;
  if (total <= 0) return { youth: DEFAULT_YOUTH_SHARE, working: DEFAULT_WORKING_SHARE, senior: DEFAULT_SENIOR_SHARE };
  return { youth: youth / total, working: working / total, senior: senior / total };
}

/** Samples an integer age within the chosen adult band. */
function sampleAge(ageBand: AgeBand, rng: () => number): number {
  if (ageBand === 'youth') return 18 + Math.floor(rng() * 12);
  if (ageBand === 'working_age') return 30 + Math.floor(rng() * 30);
  return 60 + Math.floor(rng() * 25);
}

/** Samples employment status calibrated to state sex LFPR, unemployment rate, and age band. */
function sampleEmploymentStatus(
  state: StateData,
  sex: 'female' | 'male',
  ageBand: AgeBand,
  ageShares: { youth: number; working: number; senior: number },
  rng: () => number,
): EmploymentStatus {
  const labour = state.domains?.labour;
  const femaleShare = clamp((state.domains?.demographics?.femaleSharePct ?? DEFAULT_FEMALE_SHARE * 100) / 100, 0.2, 0.8);
  const overallPart = clamp((labour?.participationRatePct ?? DEFAULT_PARTICIPATION_RATE * 100) / 100, 0.2, 0.95);
  const femalePart = clamp((labour?.femaleParticipationRatePct ?? DEFAULT_FEMALE_PARTICIPATION_RATE * 100) / 100, 0.15, 0.95);
  const malePart = clamp((overallPart - femaleShare * femalePart) / (1 - femaleShare), 0.2, 0.98);
  const unempRate = clamp((labour?.unemploymentRatePct ?? DEFAULT_UNEMPLOYMENT_RATE * 100) / 100, 0, 0.5);

  const basePart = sex === 'female' ? femalePart : malePart;
  const seniorPart = Math.min(0.2, basePart * 0.25);
  const youthPart = clamp(basePart * 0.85, 0.1, 0.95);
  const workingPart = clamp(
    (basePart - ageShares.senior * seniorPart - ageShares.youth * youthPart) / Math.max(ageShares.working, 0.1),
    0.15,
    0.96,
  );

  const partProb = ageBand === 'senior' ? seniorPart : ageBand === 'youth' ? youthPart : workingPart;
  if (rng() >= partProb) return 'outside_labour_force';
  return rng() < unempRate ? 'unemployed' : 'employed';
}

/** Samples a plausible household type conditioned on age band (always tagged assumed). */
function sampleHouseholdType(ageBand: AgeBand, rng: () => number): HouseholdType {
  const roll = rng();
  if (ageBand === 'youth') {
    if (roll < 0.52) return 'single';
    if (roll < 0.88) return 'married';
    if (roll < 0.95) return 'single_parent';
    return 'divorced';
  }
  if (ageBand === 'senior') {
    if (roll < 0.56) return 'married';
    if (roll < 0.86) return 'widowed';
    if (roll < 0.94) return 'single';
    return 'divorced';
  }
  if (roll < 0.68) return 'married';
  if (roll < 0.80) return 'single';
  if (roll < 0.91) return 'single_parent';
  if (roll < 0.97) return 'divorced';
  return 'widowed';
}

/** Samples plausible eligible children count conditioned on household type and age band (always tagged assumed). */
function sampleEligibleChildren(householdType: HouseholdType, ageBand: AgeBand, rng: () => number): number {
  if (householdType === 'single') return 0;
  if (ageBand === 'senior') return rng() < 0.8 ? 0 : 1;
  if (householdType === 'single_parent') return 1 + Math.floor(rng() * 3);
  if (householdType === 'married') return Math.floor(rng() * 5);
  return rng() < 0.6 ? 0 : 1 + Math.floor(rng() * 2);
}

/** Formats monthly Ringgit amounts Malaysian-style, e.g. RM2,450. */
function formatRinggit(amount: number): string {
  return `RM${String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

/** Concise plain-English fallback story summarizing the citizen's OpenDOSM profile. */
function buildFallbackStory(
  name: string,
  age: number,
  stateName: string,
  income: number,
  profile: CitizenProfile,
): string {
  const tags: string[] = [];
  if (profile.povertyStatus === 'hardcore') tags.push('hardcore poverty');
  else if (profile.povertyStatus === 'absolute') tags.push('absolute poverty');
  if (profile.employmentStatus === 'unemployed') tags.push('unemployed');
  else if (profile.employmentStatus === 'outside_labour_force') tags.push('outside the labour force');
  if (!profile.hasInternet) tags.push('no internet access');
  if (profile.citizenship === 'non_citizen') tags.push('non-citizen');
  const head = `${name}, ${age}, in ${stateName}, earns ${formatRinggit(income)} a month (p${profile.incomePercentile})`;
  return tags.length > 0 ? `${head}: ${tags.join(', ')}.` : `${head}.`;
}

/** Generates a deterministic, seeded OpenDOSM stratified sample of Malaysian citizens across selected states. */
export function generateStratifiedCitizens(options: StratifiedOptions): Citizen[] {
  const count = options.count ?? DEFAULT_COUNT;
  const round = options.round ?? DEFAULT_ROUND;
  if (count <= 0) return [];

  const stateByCode = new Map(options.dataPack.states.map(state => [state.code, state]));
  const matchedStates: StateData[] = [];
  const seenStates = new Set<StateCode>();
  for (const code of options.states) {
    if (seenStates.has(code)) continue;
    const state = stateByCode.get(code);
    if (state) {
      seenStates.add(code);
      matchedStates.push(state);
    }
  }
  if (matchedStates.length === 0) return [];

  const idPrefix = options.idPrefix ?? (matchedStates.length === 1 ? `CZ-${matchedStates[0]!.code}` : 'CZ');
  const lightweight = options.lightweight ?? false;
  const allocations = allocateStateCounts(matchedStates, count);
  const seedHash = fnv1a32(String(options.seed));
  const rng = mulberry32(seedHash);

  const citizens: Citizen[] = [];
  let globalIndex = 0;

  for (const state of matchedStates) {
    const n = allocations.get(state.code) ?? 0;
    if (n <= 0) continue;

    const sortedBins = [...state.incomePercentiles].sort((a, b) => a.p - b.p);
    const hasPercentiles = sortedBins.length > 0;
    const percentileLookup = buildPercentileLookup(sortedBins);
    const fallbackIncome = state.domains?.income?.medianMonthlyRm ?? DEFAULT_EXPENDITURE_MEAN_RM;
    const expMean = state.domains?.income?.expenditureMeanMonthlyRm;
    const poverty = state.domains?.poverty;
    const demo = state.domains?.demographics;
    const ageShares = normalizedAgeShares(state);
    const stateContext = lightweight ? undefined : buildStateContext(state);

    const femaleShare = clamp((demo?.femaleSharePct ?? DEFAULT_FEMALE_SHARE * 100) / 100, 0, 1);
    const citizenShare = clamp((demo?.citizenSharePct ?? DEFAULT_CITIZEN_SHARE * 100) / 100, 0, 1);

    const ageBands = sampleCategorical<AgeBand>(
      n,
      [
        { value: 'youth', weight: ageShares.youth },
        { value: 'working_age', weight: ageShares.working },
        { value: 'senior', weight: ageShares.senior },
      ],
      rng,
    );
    const sexes = sampleCategorical<'female' | 'male'>(
      n,
      [
        { value: 'female', weight: femaleShare },
        { value: 'male', weight: 1 - femaleShare },
      ],
      rng,
    );
    const citizenships = sampleCategorical<'citizen' | 'non_citizen'>(
      n,
      [
        { value: 'citizen', weight: citizenShare },
        { value: 'non_citizen', weight: 1 - citizenShare },
      ],
      rng,
    );

    interface DraftSlot {
      incomePercentile: number;
      householdIncome: number;
      povertyStatus: PovertyStatus;
      belowMeanExpenditure: boolean;
      ageBand: AgeBand;
      age: number;
      sex: 'female' | 'male';
      citizenship: 'citizen' | 'non_citizen';
      employmentStatus: EmploymentStatus;
      hasInternet: boolean;
      offlineRisk: number;
    }

    const drafts: DraftSlot[] = [];
    for (let i = 0; i < n; i += 1) {
      const stratumPos = (i + rng()) * (100 / n);
      const incomePercentile = clampInt(Math.floor(stratumPos) + 1, 1, 100);
      const householdIncome = sampleIncomeForPercentile(incomePercentile, percentileLookup, fallbackIncome, rng);
      const povertyStatus = derivePovertyStatus(incomePercentile, poverty);
      const belowMeanExpenditure = expMean !== undefined
        ? householdIncome < expMean
        : householdIncome < DEFAULT_EXPENDITURE_MEAN_RM;
      const ageBand = ageBands[i]!;
      const age = sampleAge(ageBand, rng);
      const sex = sexes[i]!;
      const citizenship = citizenships[i]!;
      const employmentStatus = sampleEmploymentStatus(state, sex, ageBand, ageShares, rng);

      const offlineRisk = (povertyStatus === 'hardcore' ? 3.0 : povertyStatus === 'absolute' ? 1.5 : 0)
        + (ageBand === 'senior' ? 2.5 : 0)
        + (incomePercentile <= 20 ? 1.0 : incomePercentile <= 40 ? 0.4 : 0)
        + (employmentStatus === 'outside_labour_force' ? 0.3 : 0)
        + rng() * 1.5;

      drafts.push({
        incomePercentile,
        householdIncome,
        povertyStatus,
        belowMeanExpenditure,
        ageBand,
        age,
        sex,
        citizenship,
        employmentStatus,
        hasInternet: true,
        offlineRisk,
      });
    }

    // Calibrated digital access: preserve state internetAccessPct closely while concentrating offline
    // risk among Miskin Tegar (hardcore poverty), Warga Emas (seniors), and lower-income strata.
    const internetPct = clamp(state.internetAccessPct?.value ?? DEFAULT_INTERNET_PCT, 0, 100);
    const exactOffline = n * (1 - internetPct / 100);
    const offlineFloor = Math.floor(exactOffline);
    const offlineCount = clampInt(offlineFloor + (rng() < exactOffline - offlineFloor ? 1 : 0), 0, n);

    if (offlineCount > 0) {
      const rankedIndices = drafts
        .map((slot, index) => ({ index, risk: slot.offlineRisk }))
        .sort((a, b) => b.risk - a.risk || a.index - b.index);
      for (let k = 0; k < offlineCount; k += 1) {
        drafts[rankedIndices[k]!.index]!.hasInternet = false;
      }
    }

    const provenance: Record<string, 'data' | 'assumed'> | undefined = lightweight ? undefined : {
      state: 'data',
      householdIncome: hasPercentiles ? 'data' : 'assumed',
      incomePercentile: hasPercentiles ? 'data' : 'assumed',
      belowMeanExpenditure: expMean !== undefined ? 'data' : 'assumed',
      povertyStatus: poverty ? 'data' : 'assumed',
      age: demo ? 'data' : 'assumed',
      ageBand: demo ? 'data' : 'assumed',
      sex: demo ? 'data' : 'assumed',
      citizenship: demo ? 'data' : 'assumed',
      employmentStatus: state.domains?.labour ? 'data' : 'assumed',
      hasInternet: state.internetAccessPct ? 'data' : 'assumed',
      appAccess: state.internetAccessPct ? 'data' : 'assumed',
      householdType: 'assumed',
      eligibleChildren: 'assumed',
      onRecipientList: 'assumed',
      counterReachable: 'assumed',
      hasHelper: 'assumed',
      actsOnDay: 'assumed',
    };

    const stateEvidenceRef = state.households ? `hh_profile_state (${state.households.year})` : undefined;
    const incomeEvidenceRef = hasPercentiles ? `hies_state_percentile (${state.incomeYear})` : undefined;
    const ageEvidenceRef = demo ? `population_state (${demo.year})` : undefined;
    const internetEvidenceRef = state.internetAccessPct ? `hh_access_internet (${state.internetAccessPct.year})` : undefined;
    const incomeSource: 'data' | 'assumed' = hasPercentiles ? 'data' : 'assumed';
    const demoSource: 'data' | 'assumed' = demo ? 'data' : 'assumed';
    const internetSource: 'data' | 'assumed' = state.internetAccessPct ? 'data' : 'assumed';

    for (const draft of drafts) {
      const householdType = sampleHouseholdType(draft.ageBand, rng);
      const eligibleChildren = sampleEligibleChildren(householdType, draft.ageBand, rng);
      const onRecipientListProb = draft.citizenship === 'non_citizen' ? 0.6 : draft.povertyStatus === 'hardcore' ? 0.8 : 0.9;
      const onRecipientList = rng() < onRecipientListProb;
      const counterBaseProb = state.region === 'east' ? 0.76 : 0.88;
      const counterReachable = rng() < (draft.ageBand === 'senior' ? counterBaseProb - 0.1 : counterBaseProb);
      const hasHelper = rng() < (householdType === 'married' ? 0.6 : 0.4);
      const actsOnDay = rng() < 0.88 ? 'in_window' : 'after_deadline';

      const facts: Fact[] = [
        {
          key: 'state',
          value: state.code,
          source: 'data',
          ...(stateEvidenceRef ? { evidenceRef: stateEvidenceRef } : {}),
        },
        {
          key: 'householdIncome',
          value: draft.householdIncome,
          source: incomeSource,
          ...(incomeEvidenceRef ? { evidenceRef: incomeEvidenceRef } : {}),
        },
        {
          key: 'age',
          value: draft.age,
          source: demoSource,
          ...(ageEvidenceRef ? { evidenceRef: ageEvidenceRef } : {}),
        },
        { key: 'householdType', value: householdType, source: 'assumed' },
        { key: 'eligibleChildren', value: eligibleChildren, source: 'assumed' },
        { key: 'onRecipientList', value: onRecipientList, source: 'assumed' },
        {
          key: 'appAccess',
          value: draft.hasInternet ? 'usable' : 'not_usable',
          source: internetSource,
          ...(internetEvidenceRef ? { evidenceRef: internetEvidenceRef } : {}),
        },
        { key: 'counterReachable', value: counterReachable, source: 'assumed' },
        { key: 'hasHelper', value: hasHelper, source: 'assumed' },
        { key: 'actsOnDay', value: actsOnDay, source: 'assumed' },
        { key: 'citizenship', value: draft.citizenship, source: demoSource, ...(ageEvidenceRef ? { evidenceRef: ageEvidenceRef } : {}) },
      ];

      const profile: CitizenProfile = lightweight
        ? {
          sex: draft.sex,
          citizenship: draft.citizenship,
          ageBand: draft.ageBand,
          employmentStatus: draft.employmentStatus,
          povertyStatus: draft.povertyStatus,
          belowMeanExpenditure: draft.belowMeanExpenditure,
          hasInternet: draft.hasInternet,
          incomePercentile: draft.incomePercentile,
        }
        : {
          sex: draft.sex,
          citizenship: draft.citizenship,
          ageBand: draft.ageBand,
          employmentStatus: draft.employmentStatus,
          povertyStatus: draft.povertyStatus,
          belowMeanExpenditure: draft.belowMeanExpenditure,
          hasInternet: draft.hasInternet,
          incomePercentile: draft.incomePercentile,
          ...(stateContext ? { stateContext: { ...stateContext } } : {}),
          ...(provenance ? { provenance: { ...provenance } } : {}),
        };

      const name = lightweight ? '' : pickNameForSex(globalIndex + (seedHash % 97), draft.sex).name;
      const story = lightweight ? '' : buildFallbackStory(name, draft.age, state.name, draft.householdIncome, profile);
      const id = `${idPrefix}-${String(globalIndex + 1).padStart(4, '0')}`;
      globalIndex += 1;

      citizens.push({
        id,
        name,
        story,
        facts,
        origin: 'stratified',
        round,
        createdInVersion: options.version,
        profile,
      });
    }
  }

  return citizens;
}
