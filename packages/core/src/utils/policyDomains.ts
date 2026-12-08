import type { StateData } from '../types/dataPack.js';
import type { PolicyModel } from '../types/policy.js';

// Pure, deterministic selection of relevant OpenDOSM indicator domains for a policy model,
// and formatting of those indicators for a state (with provenance year + catalogue URL).

export const POLICY_DOMAINS = [
  'income_poverty',
  'demographics',
  'inflation',
  'labour',
  'digital',
  'education',
  'healthcare',
  'economy',
] as const;

export type PolicyDomain = (typeof POLICY_DOMAINS)[number];

export const DOMAIN_LABELS: Record<PolicyDomain, string> = {
  income_poverty: 'Income & Poverty',
  demographics: 'Demographics',
  inflation: 'Cost of Living & Inflation',
  labour: 'Labour & Employment',
  digital: 'Digital & Internet Access',
  education: 'Education',
  healthcare: 'Healthcare Capacity',
  economy: 'State Economy & GDP',
};

export interface StateIndicator {
  domain: PolicyDomain;
  key: string;
  label: string;
  formattedValue: string;
  value: number;
  year: number;
  source: string;
}

const INTERNET_FALLBACK_SOURCE = 'https://open.dosm.gov.my/data-catalogue/hh_access_internet';

const DOMAIN_PATTERNS: Record<Exclude<PolicyDomain, 'income_poverty' | 'demographics'>, readonly RegExp[]> = {
  inflation: [
    /\binflation\b/i,
    /\bcpi\b/i,
    /\bcost of living\b/i,
    /\bliving cost\b/i,
    /\bconsumer price/i,
    /\bprices?\s+(?:hike|increase|rise|control|stabilis|stabiliz)/i,
    /\bfood\s+price/i,
    /\bgrocer(?:y|ies)\b/i,
    /\bessential\s+goods\b/i,
    /\bbasic\s+needs\b/i,
    /\bfuel\b/i,
    /\bpetrol\b/i,
    /\bdiesel\b/i,
    /\btransport\s+cost/i,
    /\butilit(?:y|ies)\b/i,
    /\belectricity\s+(?:bill|tariff|rebate)/i,
    /\brental\b/i,
    /\binflasi\b/i,
    /\bkos\s+sara\s+hidup\b/i,
    /\bharga\s+(?:barang|makanan|keperluan|minyak)/i,
    /\bbarangan?\s+(?:asas|keperluan)\b/i,
    /\bkeperluan\s+asas\b/i,
    /\bbahan\s+api\b/i,
    /\bbil\s+elektrik\b/i,
    /\bsewa\s+rumah\b/i,
  ],
  labour: [
    /\bemploy(?:ed|ment|er|ers|ee|ees)?\b/i,
    /\bunemploy(?:ed|ment)?\b/i,
    /\blabou?r\b/i,
    /\bworkforce\b/i,
    /\bworkers?\b/i,
    /\bwages?\b/i,
    /\bminimum\s+wage\b/i,
    /\bsalar(?:y|ies)\b/i,
    /\bjobs?\b/i,
    /\bjobless\b/i,
    /\bretrench(?:ed|ment)?\b/i,
    /\blayoffs?\b/i,
    /\bself[- ]employed\b/i,
    /\bgig\s+worker/i,
    /\bapprentice(?:ship)?\b/i,
    /\bupskill(?:ing)?\b/i,
    /\breskill(?:ing)?\b/i,
    /\binformal\s+sector\b/i,
    /\bepf\b/i,
    /\bsocso\b/i,
    /\bperkeso\b/i,
    /\bkwsp\b/i,
    /\bpekerja(?:an)?\b/i,
    /\bpenganggur(?:an)?\b/i,
    /\bgaji\b/i,
    /\bupah\b/i,
    /\btenaga\s+kerja\b/i,
    /\bbekerja\s+sendiri\b/i,
    /\bbuang\s+kerja\b/i,
    /\bpemberhentian\s+kerja\b/i,
    /\blatihan\s+kemahiran\b/i,
    /\bmajikan\b/i,
  ],
  digital: [
    /\bdigital\b/i,
    /\binternet\b/i,
    /\bbroadband\b/i,
    /\bonline\b/i,
    /\bportal\b/i,
    /\bmobile\s+app\b/i,
    /\bapp\b/i,
    /\bsmartphone\b/i,
    /\be-?wallet\b/i,
    /\be-?tunai\b/i,
    /\be-?madani\b/i,
    /\be-?payment\b/i,
    /\bqr\s+(?:code|pay)/i,
    /\bmysejahtera\b/i,
    /\bpadu\b/i,
    /\bconnectivity\b/i,
    /\bs\s+pay\b/i,
    /\bjalur\s+lebar\b/i,
    /\bdalam\s+talian\b/i,
    /\baplikasi\b/i,
    /\btelefon\s+pintar\b/i,
    /\be-?dompet\b/i,
    /\bcapaian\s+internet\b/i,
  ],
  education: [
    /\beducation(?:al)?\b/i,
    /\bschool(?:s|ing)?\b/i,
    /\bstudents?\b/i,
    /\bpupils?\b/i,
    /\buniversit(?:y|ies)\b/i,
    /\bcolleges?\b/i,
    /\bscholarships?\b/i,
    /\bbursar(?:y|ies)\b/i,
    /\btuition\b/i,
    /\bptptn\b/i,
    /\btvet\b/i,
    /\bpreschool\b/i,
    /\bkindergarten\b/i,
    /\bhigher\s+education\b/i,
    /\bteachers?\b/i,
    /\btextbooks?\b/i,
    /\bpendidikan\b/i,
    /\bsekolah\b/i,
    /\bpersekolahan\b/i,
    /\bpelajar\b/i,
    /\bmurid\b/i,
    /\buniversiti\b/i,
    /\bkolej\b/i,
    /\bbiasiswa\b/i,
    /\byuran\b/i,
    /\binstitusi\s+pengajian\b/i,
    /\bipt[as]?\b/i,
    /\bpengajian\s+tinggi\b/i,
    /\btadika\b/i,
    /\btaska\b/i,
    /\bguru\b/i,
  ],
  healthcare: [
    /\bhealth(?:care)?\b/i,
    /\bmedical\b/i,
    /\bhospitals?\b/i,
    /\bclinics?\b/i,
    /\bdoctors?\b/i,
    /\bnurses?\b/i,
    /\bpatients?\b/i,
    /\btreatment\b/i,
    /\bmedicines?\b/i,
    /\bmedication\b/i,
    /\bvaccin(?:e|ation)\b/i,
    /\bdialysis\b/i,
    /\bmaternal\b/i,
    /\bmental\s+health\b/i,
    /\bchronic\s+illness\b/i,
    /\bpeka\s+b40\b/i,
    /\bmysalam\b/i,
    /\bhealth\s+screening\b/i,
    /\bwards?\b/i,
    /\bambulance\b/i,
    /\bkesihatan\b/i,
    /\bperubatan\b/i,
    /\bklinik\b/i,
    /\bdoktor\b/i,
    /\bjururawat\b/i,
    /\bpesakit\b/i,
    /\brawatan\b/i,
    /\bubat(?:an)?\b/i,
    /\bvaksin\b/i,
    /\bdialisis\b/i,
    /\bpenyakit\s+kronik\b/i,
    /\bsaringan\s+kesihatan\b/i,
    /\bwad\b/i,
  ],
  economy: [
    /\beconom(?:y|ic)\b/i,
    /\bgdp\b/i,
    /\bsmes?\b/i,
    /\bmsmes?\b/i,
    /\bsmall\s+business(?:es)?\b/i,
    /\bmicro[- ]?enterprises?\b/i,
    /\bentrepreneurs?(?:hip)?\b/i,
    /\bmerchants?\b/i,
    /\bvendors?\b/i,
    /\bhawkers?\b/i,
    /\btraders?\b/i,
    /\bfarmers?\b/i,
    /\bagricultur(?:e|al)\b/i,
    /\bfisher(?:man|men|y|ies)\b/i,
    /\bmanufactur(?:ing|er)\b/i,
    /\bexports?\b/i,
    /\binvestments?\b/i,
    /\bindustr(?:y|ial)\b/i,
    /\bstartups?\b/i,
    /\bcommercial\b/i,
    /\btrade\b/i,
    /\bconstruction\b/i,
    /\bmining\b/i,
    /\bservices\s+sector\b/i,
    /\bbusiness\s+(?:grant|loan|financing|licen[cs]e)\b/i,
    /\bekonomi\b/i,
    /\bkdnk\b/i,
    /\bpks\b/i,
    /\bpmks\b/i,
    /\bperusahaan\s+(?:mikro|kecil|sederhana)\b/i,
    /\busahawan\b/i,
    /\bpeniaga\b/i,
    /\bpenjaja\b/i,
    /\bpertanian\b/i,
    /\bpetani\b/i,
    /\bnelayan\b/i,
    /\bpembuatan\b/i,
    /\bperindustrian\b/i,
    /\bperniagaan\b/i,
    /\bpelaburan\b/i,
    /\beksport\b/i,
    /\bpembinaan\b/i,
    /\bperlombongan\b/i,
    /\bgeran\s+perniagaan\b/i,
  ],
};

function formatInt(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

function formatRm(value: number): string {
  return `RM${formatInt(value)}`;
}

function formatPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

function internetSourceUrl(sources: readonly string[]): string {
  const match = sources.find((entry) => entry.includes('internet'));
  if (!match) return INTERNET_FALLBACK_SOURCE;
  const url = match.trim().split(/\s+/)[0];
  return url && url.startsWith('https://') ? url : INTERNET_FALLBACK_SOURCE;
}

/** Collects all policy text fragments from clauses, readings, and rule labels safely. */
function collectPolicyCorpus(model: PolicyModel): string {
  const clauses = (model.clauses as PolicyModel['clauses'] | undefined) ?? [];
  const readings = (model.readings as PolicyModel['readings'] | undefined) ?? [];
  const rules = (model.rules as PolicyModel['rules'] | undefined) ?? [];
  const parts: string[] = [];

  for (const clause of clauses) {
    if (clause.heading) parts.push(clause.heading);
    if (clause.text) parts.push(clause.text);
  }
  for (const reading of readings) {
    if (reading.plainSummary) parts.push(reading.plainSummary);
  }
  for (const rule of rules) {
    if (rule.kind === 'eligibility' && rule.category) parts.push(rule.category);
    if ((rule.kind === 'step' || rule.kind === 'deadline') && rule.stepName) parts.push(rule.stepName);
  }
  return parts.join('\n');
}

/**
 * Selects the OpenDOSM indicator domains relevant to a policy model.
 * Always includes `income_poverty` and `demographics`, and activates additional
 * domains deterministically from clauses, readings, and structured rules.
 */
export function selectRelevantDomains(model: PolicyModel): PolicyDomain[] {
  const active = new Set<PolicyDomain>(['income_poverty', 'demographics']);
  if (!model || typeof model !== 'object') {
    return POLICY_DOMAINS.filter((domain) => active.has(domain));
  }

  const rules = (model.rules as PolicyModel['rules'] | undefined) ?? [];
  for (const rule of rules) {
    if (rule.kind === 'step' && rule.channels.includes('app')) {
      active.add('digital');
    }
    if (rule.kind === 'eligibility' && rule.conditions.some((cond) => cond.field === 'eligibleChildren')) {
      active.add('education');
    }
  }

  const corpus = collectPolicyCorpus(model);
  if (corpus) {
    for (const [domain, patterns] of Object.entries(DOMAIN_PATTERNS) as Array<[
      Exclude<PolicyDomain, 'income_poverty' | 'demographics'>,
      readonly RegExp[],
    ]>) {
      if (patterns.some((pattern) => pattern.test(corpus))) {
        active.add(domain);
      }
    }
  }

  return POLICY_DOMAINS.filter((domain) => active.has(domain));
}

/**
 * Extracts formatted English indicators with year and OpenDOSM provenance for each
 * requested domain present on the state. Returns [] when `state.domains` is absent.
 */
export function extractStateIndicators(state: StateData, domains: readonly PolicyDomain[]): StateIndicator[] {
  const stateDomains = state.domains;
  if (!stateDomains) return [];

  const seen = new Set<PolicyDomain>();
  const out: StateIndicator[] = [];

  for (const domain of domains) {
    if (seen.has(domain)) continue;
    seen.add(domain);

    switch (domain) {
      case 'income_poverty': {
        const inc = stateDomains.income;
        if (inc) {
          out.push(
            { domain, key: 'income_median', label: 'Median monthly household income', formattedValue: formatRm(inc.medianMonthlyRm), value: inc.medianMonthlyRm, year: inc.year, source: inc.source },
            { domain, key: 'income_mean', label: 'Mean monthly household income', formattedValue: formatRm(inc.meanMonthlyRm), value: inc.meanMonthlyRm, year: inc.year, source: inc.source },
            { domain, key: 'expenditure_mean', label: 'Mean monthly household expenditure', formattedValue: formatRm(inc.expenditureMeanMonthlyRm), value: inc.expenditureMeanMonthlyRm, year: inc.year, source: inc.source },
            { domain, key: 'gini', label: 'Income inequality (Gini)', formattedValue: inc.gini.toFixed(3), value: inc.gini, year: inc.year, source: inc.source },
          );
        }
        const pov = stateDomains.poverty;
        if (pov) {
          out.push(
            { domain, key: 'poverty_absolute', label: 'Absolute poverty rate', formattedValue: formatPct(pov.absolutePct), value: pov.absolutePct, year: pov.year, source: pov.source },
            { domain, key: 'poverty_hardcore', label: 'Hardcore poverty rate', formattedValue: formatPct(pov.hardcorePct), value: pov.hardcorePct, year: pov.year, source: pov.source },
            { domain, key: 'poverty_relative', label: 'Relative poverty rate', formattedValue: formatPct(pov.relativePct), value: pov.relativePct, year: pov.year, source: pov.source },
          );
        }
        break;
      }
      case 'demographics': {
        const demo = stateDomains.demographics;
        if (demo) {
          out.push(
            { domain, key: 'total_population', label: 'Total population', formattedValue: formatInt(demo.totalPopulation), value: demo.totalPopulation, year: demo.year, source: demo.source },
            { domain, key: 'youth_share', label: 'Youth share (ages 15-29)', formattedValue: formatPct(demo.youthSharePct), value: demo.youthSharePct, year: demo.year, source: demo.source },
            { domain, key: 'working_age_share', label: 'Working-age share (ages 15-59)', formattedValue: formatPct(demo.workingAgeSharePct), value: demo.workingAgeSharePct, year: demo.year, source: demo.source },
            { domain, key: 'senior_share', label: 'Senior share (ages 60+)', formattedValue: formatPct(demo.seniorSharePct), value: demo.seniorSharePct, year: demo.year, source: demo.source },
            { domain, key: 'female_share', label: 'Female population share', formattedValue: formatPct(demo.femaleSharePct), value: demo.femaleSharePct, year: demo.year, source: demo.source },
            { domain, key: 'citizen_share', label: 'Citizen population share', formattedValue: formatPct(demo.citizenSharePct), value: demo.citizenSharePct, year: demo.year, source: demo.source },
          );
        }
        break;
      }
      case 'inflation': {
        const inf = stateDomains.inflation;
        if (inf) {
          out.push(
            { domain, key: 'cpi_overall_yoy', label: 'Headline inflation (YoY)', formattedValue: formatPct(inf.overallYoyPct), value: inf.overallYoyPct, year: inf.year, source: inf.source },
            { domain, key: 'cpi_food_yoy', label: 'Food & beverages inflation (YoY)', formattedValue: formatPct(inf.foodYoyPct), value: inf.foodYoyPct, year: inf.year, source: inf.source },
            { domain, key: 'cpi_housing_yoy', label: 'Housing & utilities inflation (YoY)', formattedValue: formatPct(inf.housingYoyPct), value: inf.housingYoyPct, year: inf.year, source: inf.source },
            { domain, key: 'cpi_health_yoy', label: 'Health inflation (YoY)', formattedValue: formatPct(inf.healthYoyPct), value: inf.healthYoyPct, year: inf.year, source: inf.source },
            { domain, key: 'cpi_transport_yoy', label: 'Transport inflation (YoY)', formattedValue: formatPct(inf.transportYoyPct), value: inf.transportYoyPct, year: inf.year, source: inf.source },
          );
        }
        break;
      }
      case 'labour': {
        const lab = stateDomains.labour;
        if (lab) {
          out.push(
            { domain, key: 'labour_participation', label: 'Labour force participation rate', formattedValue: formatPct(lab.participationRatePct), value: lab.participationRatePct, year: lab.year, source: lab.source },
            { domain, key: 'unemployment_rate', label: 'Unemployment rate', formattedValue: formatPct(lab.unemploymentRatePct), value: lab.unemploymentRatePct, year: lab.year, source: lab.source },
            { domain, key: 'female_participation', label: 'Female labour force participation', formattedValue: formatPct(lab.femaleParticipationRatePct), value: lab.femaleParticipationRatePct, year: lab.year, source: lab.source },
            { domain, key: 'employed_persons', label: 'Employed persons', formattedValue: formatInt(lab.employed), value: lab.employed, year: lab.year, source: lab.source },
            { domain, key: 'unemployed_persons', label: 'Unemployed persons', formattedValue: formatInt(lab.unemployed), value: lab.unemployed, year: lab.year, source: lab.source },
          );
        }
        break;
      }
      case 'digital': {
        if (state.internetAccessPct) {
          out.push({
            domain,
            key: 'internet_access',
            label: 'Households with internet access',
            formattedValue: formatPct(state.internetAccessPct.value),
            value: state.internetAccessPct.value,
            year: state.internetAccessPct.year,
            source: internetSourceUrl(state.sources),
          });
        }
        break;
      }
      case 'education': {
        const edu = stateDomains.education;
        if (edu) {
          out.push(
            { domain, key: 'primary_completion', label: 'Primary school completion rate', formattedValue: formatPct(edu.primaryCompletionPct), value: edu.primaryCompletionPct, year: edu.year, source: edu.source },
            { domain, key: 'lower_secondary_completion', label: 'Lower secondary completion rate', formattedValue: formatPct(edu.lowerSecondaryCompletionPct), value: edu.lowerSecondaryCompletionPct, year: edu.year, source: edu.source },
            { domain, key: 'upper_secondary_completion', label: 'Upper secondary completion rate', formattedValue: formatPct(edu.upperSecondaryCompletionPct), value: edu.upperSecondaryCompletionPct, year: edu.year, source: edu.source },
          );
        }
        break;
      }
      case 'healthcare': {
        const beds = stateDomains.hospitalBeds;
        if (beds) {
          out.push(
            { domain, key: 'hospital_beds', label: 'Hospital beds', formattedValue: formatInt(beds.totalBeds), value: beds.totalBeds, year: beds.year, source: beds.source },
            { domain, key: 'hospital_beds_per_10k', label: 'Hospital beds per 10,000 population', formattedValue: beds.bedsPer10kPop.toFixed(1), value: beds.bedsPer10kPop, year: beds.year, source: beds.source },
          );
        }
        const staff = stateDomains.healthcareStaff;
        if (staff) {
          out.push(
            { domain, key: 'healthcare_staff_per_10k', label: 'Healthcare staff per 10,000 population', formattedValue: staff.staffPer10kPop.toFixed(1), value: staff.staffPer10kPop, year: staff.year, source: staff.source },
            { domain, key: 'doctors', label: 'Doctors', formattedValue: formatInt(staff.doctors), value: staff.doctors, year: staff.year, source: staff.source },
            { domain, key: 'nurses', label: 'Nurses', formattedValue: formatInt(staff.nurses), value: staff.nurses, year: staff.year, source: staff.source },
          );
        }
        break;
      }
      case 'economy': {
        const econ = stateDomains.economy;
        if (econ) {
          out.push(
            { domain, key: 'real_gdp', label: 'Real GDP', formattedValue: `RM${formatInt(econ.realGdpRmMillion)}M`, value: econ.realGdpRmMillion, year: econ.year, source: econ.source },
            { domain, key: 'gdp_services', label: 'Services share of GDP', formattedValue: formatPct(econ.servicesPct), value: econ.servicesPct, year: econ.year, source: econ.source },
            { domain, key: 'gdp_manufacturing', label: 'Manufacturing share of GDP', formattedValue: formatPct(econ.manufacturingPct), value: econ.manufacturingPct, year: econ.year, source: econ.source },
            { domain, key: 'gdp_agriculture', label: 'Agriculture share of GDP', formattedValue: formatPct(econ.agriculturePct), value: econ.agriculturePct, year: econ.year, source: econ.source },
            { domain, key: 'gdp_construction', label: 'Construction share of GDP', formattedValue: formatPct(econ.constructionPct), value: econ.constructionPct, year: econ.year, source: econ.source },
            { domain, key: 'gdp_mining', label: 'Mining & quarrying share of GDP', formattedValue: formatPct(econ.miningPct), value: econ.miningPct, year: econ.year, source: econ.source },
          );
        }
        break;
      }
    }
  }

  return out;
}
