import type { ImpactDelta } from '../types/impact.js';
import type { Severity } from '../types/issue.js';
import type { IssueOutcome, IssueVerdict } from '../types/remediation.js';

// An offline copy of the in-app English sample "National Targeted Cost-of-Living Aid Policy (STR & SARA)": its three
// PDF pages as the app's PDF reader extracts them (page footers and the reference list included), and readings rebuilt
// by hand from the live STR & SARA run in the UI audit (docs/reviews/2026-12-08-ui-audit.md), so tests replay the same
// patterns with no AI call. The readings are reconstructions of what the AI answered, not a stored run.

export interface StrSaraSample {
  pages: string[];
  /** The retest from version 1 to version 2: each issue's verdict and the modelled change, rebuilt from the audit's
   * figures. The modelled households moved from Unclear to Blocked; no test citizen lost a claim. */
  retestV2: { issueOutcomes: IssueOutcome[]; impactDelta: ImpactDelta };
}

/** One verdict of the rebuilt retest. */
function verdict(issueId: string, severity: Severity, verdict: IssueVerdict, before: number, after: number): IssueOutcome {
  const basis = verdict === 'fixed' ? 'barrier_gone' : 'barrier_persists';
  return { issueId, severity, verdict, basis, witnessesBefore: before, witnessesAfter: after };
}

/** The six near-copies on one clause, each found with one test citizen. */
const nearCopies = ['CZ-005', 'CZ-006', 'CZ-007', 'CZ-008', 'CZ-009', 'CZ-010'].map((id) => verdict(id, 'medium', 'open', 1, 1));

/** The National Targeted Cost-of-Living Aid Policy (STR & SARA) sample's pages and rebuilt readings. */
export const strSara: StrSaraSample = {
  pages: [
    "GOVERNMENT OF MALAYSIA\nMINISTRY OF FINANCE (MOF)\nNATIONAL TARGETED COST-OF-LIVING AID\nPOLICY\nSumbangan Tunai Rahmah (STR) and Sumbangan Asas Rahmah (SARA) Framework\nIssuing Authority Ministry of Finance Malaysia (MOF)\nJurisdiction National (All States and Federal Territories of Malaysia)\nPolicy Classification Federal Direct Cash Transfer & Basic Necessities Assistance Policy\nAdministering Agencies Inland Revenue Board of Malaysia (LHDN), Bank Simpanan Nasional (BSN),\nand Yayasan MyKasih\n1. POLICY OBJECTIVE\nThis policy establishes the national framework for targeted direct cash transfers (Sumbangan Tunai Rahmah, or\nSTR) and cashless basic-necessities assistance (Sumbangan Asas Rahmah, or SARA). Its objective is to\nmitigate cost-of-living pressures on lower-income Malaysian households and individuals while maintaining\nfederal fiscal discipline through income-based targeting [1].\n2. ELIGIBILITY CRITERIA\nApplicants must be Malaysian citizens residing in Malaysia whose gross monthly income is verified against\nInland Revenue Board (LHDN) and inter-agency federal databases [2]:\nNational Targeted Cost-of-Living Aid Policy (STR & SARA) Page 1 of 3",
    "1. Households (Married, or Single Parents with Dependents):\nTier 1: Gross monthly household income of RM2,500 and below.\nTier 2: Gross monthly household income of RM2,501 to RM5,000.\nHouseholds earning RM5,001 and above are strictly ineligible, irrespective of household size, number\nof dependents, or urban cost-of-living differentials.\n2. Senior Citizens Without a Spouse: Aged 60 years and above, without a spouse, with gross monthly\nincome of RM5,000 and below.\n3. Single Individuals: Aged 21 to 59 years (or aged 19 to 59 years for registered Persons with Disabilities /\nOKU) with gross monthly income of RM2,500 and below. Full-time students at public or private higher\nlearning institutions (IPTA/IPTS) are excluded from applying independently.\n3. BENEFIT STRUCTURE AND ANNUAL PAYOUTS\nApproved recipients receive structured annual payouts based on income tier, household composition, and\neKasih poverty status [1] [3]:\nProgramme Eligible Category Income / Registry\nGate Annual Benefit\nSTR Cash\nAid\nTier 1 Households RM2,500 and below RM1,000 to RM2,500 (scaled by 0, 1–2, 3–\n4, or 5+ children)\nSTR Cash\nAid\nTier 2 Households RM2,501 to RM5,000 RM500 to RM1,250 (scaled by number of\nchildren)\nSTR Cash\nAid\nSenior Citizens (No\nSpouse)\nAged 60+; RM5,000\nand below\nRM600 per year\nSTR Cash\nAid\nSingle Individuals Aged 21–59; RM2,500\nand below\nRM350 to RM600 per year\nSARA Credit Poor / Hardcore Poor\nSTR Recipients\nRegistered in national\neKasih database\nRM100–RM200/month cashless credit\n(combined cap up to RM4,600/year)\n4. APPLICATION, VERIFICATION, AND DELIVERY\n1. Registration: Applicants must register or update household records online through the official LHDN STR\nportal during designated windows.\n2. STR Disbursement: Credited electronically into the recipient's active local bank account. Unbanked\nrecipients must attend a Bank Simpanan Nasional (BSN) branch in person for over-the-counter cash\ncollection [2].\n3. SARA Disbursement: Credited monthly onto the recipient's MyKad via the Yayasan MyKasih cashless\nsystem. Redemption is restricted strictly to approved essential food and household items at participating\nMyKasih partner retail outlets using MyKad verification and a 6-digit PIN.\nNational Targeted Cost-of-Living Aid Policy (STR & SARA) Page 2 of 3",
    "5. COMPLIANCE AND DISQUALIFICATION\n1. Database Discrepancies: Applications exhibiting mismatched civil registry, marital, or income records\nacross LHDN, National Registration Department (JPN), and eKasih databases are automatically rejected\npending manual appeal.\n2. Credit Expiry: Unutilised SARA credits expire at the close of the programme year and cannot be converted\ninto cash.\nREFERENCES\n1. Ministry of Finance Malaysia (MOF). (2025). Budget 2026 Touchpoint Booklet (English). Official Budget Portal of the\nMinistry of Finance Malaysia. https://belanjawan.mof.gov.my/pdf/belanjawan2026/ucapan/touchpoint-budget-en.pdf\n2. Government of Malaysia. (2026). Financial Aid — Aid, Welfare and Assistance. MyGovernment Official Portal.\nhttps://www.malaysia.gov.my/en/categories/aid-welfare-and-assistance/financial-aid\n3. Ministry of Finance Malaysia (MOF). (2026, August 18). Pre-Budget Statement 2027. Official Portal of the Ministry of\nFinance Malaysia. https://mof.gov.my/portal/images/2026/08/18/Pre-Budget-Statement-2027.pdf\nNational Targeted Cost-of-Living Aid Policy (STR & SARA) Page 3 of 3"
  ],
  retestV2: {
    issueOutcomes: [
      verdict('CZ-001', 'critical', 'fixed', 3, 0),
      verdict('CZ-002', 'critical', 'open', 10, 22),
      verdict('CZ-003', 'medium', 'fixed', 1, 0),
      verdict('CZ-004', 'medium', 'fixed', 1, 0),
      ...nearCopies,
    ],
    impactDelta: {
      fromVersion: 1, toVersion: 2,
      eligibleHouseholdsDelta: 0, eligiblePctDelta: 0,
      blockedHouseholdsDelta: 279489, blockedPctDelta: 3.0,
      notCoveredHouseholdsDelta: 0, notCoveredPctDelta: 0,
      unclearHouseholdsDelta: -279489, unclearPctDelta: -3.0,
      byStateDelta: [],
    },
  },
};
