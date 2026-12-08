// The three ready-to-use Malaysian policies offered on Policy Selection (/new). Each PDF ships in the web bundle under
// public/samples, so Vite in development and the API's static server in production both serve it at /samples/<file>.
// They are chosen to show three reaches: one state, Peninsular Malaysia only, and the whole country. Choosing one
// fetches the PDF and uploads it as a new, separate policy check, exactly as a dropped file is.

export type SampleReach = 'state' | 'peninsular' | 'national';

export interface SamplePolicy {
  id: string;
  /** The policy check's name once created, and the card's title. */
  title: string;
  fileName: string;
  reach: SampleReach;
  /** The reach tag, as in "State · Sarawak". */
  reachLabel: string;
  shortName: string;
  summary: string;
  pages: number;
}

export const SAMPLE_POLICIES: readonly SamplePolicy[] = [
  {
    id: 'skas',
    title: 'Sarawak Basic Necessities Contribution Policy (SKAS)',
    fileName: 'Sarawak_Basic_Necessities_Contribution_Policy__SKAS_.pdf',
    reach: 'state',
    reachLabel: 'Sarawak',
    shortName: 'SKAS',
    summary: 'Cashless SPay Global vouchers for Sarawakians with MyKad \u201cK\u201d status and an STR 2026 record.',
    pages: 3,
  },
  {
    id: 'budi-madani',
    title: 'Peninsular Malaysia Targeted Diesel Subsidy Policy (BUDI MADANI)',
    fileName: 'Peninsular_Malaysia_Targeted_Diesel_Subsidy_Policy__BUDI_MADANI_.pdf',
    reach: 'peninsular',
    reachLabel: 'Peninsular Malaysia',
    shortName: 'BUDI MADANI',
    summary: 'Targeted diesel relief across the Individu, Agri-Komoditi and SKDS tracks. Excludes Sabah, Sarawak and Labuan.',
    pages: 3,
  },
  {
    id: 'str-sara',
    title: 'National Targeted Cost-of-Living Aid Policy (STR & SARA)',
    fileName: 'National_Targeted_Cost-of-Living_Aid_Policy__STR___SARA_.pdf',
    reach: 'national',
    reachLabel: 'Whole Malaysia',
    shortName: 'STR & SARA',
    summary: 'Nationwide tiered STR cash transfers and SARA MyKad cashless aid for eKasih households.',
    pages: 3,
  },
];

/** The address the bundled PDF is served at, under the app's base path. */
export function samplePolicyUrl(sample: SamplePolicy): string {
  return `${import.meta.env.BASE_URL}samples/${encodeURIComponent(sample.fileName)}`;
}

/** First-page image rendered from the bundled policy PDF. */
export function samplePolicyThumbnailUrl(sample: SamplePolicy): string {
  return samplePolicyUrl(sample).replace(/\.pdf$/, '.png');
}
