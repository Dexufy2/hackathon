import type { Clause, ClauseReading, PolicyRule, Question, ReadingChunk } from '../types/policy.js';
import type { IssueKind, IssueStatus, Severity } from '../types/issue.js';
import type { IssueOutcome } from '../types/remediation.js';

// A trimmed copy of one real run of the in-app English sample "Sarawak Basic Necessities Contribution Policy (SKAS)",
// 8 Dec 2026 (docs/reviews/2026-12-08-skas-sample-run.md). It keeps the policy text, what the AI read and answered on
// each path, the issues and the one retest's verdicts, so tests replay the real misreadings without an AI call.

/** One stored issue, with its witness count instead of the test citizens' ids. */
export interface SkasRunIssue {
  id: string; key: string; kind: IssueKind; severity: Severity; type: 'confirmed' | 'judgement'; title: string;
  clauseId: string; firstSeenVersion: number; status: IssueStatus; history: { version: number; status: IssueStatus }[];
  witnessCount: number;
}

/** One stored "policy answers" reply, kept for a single clause. */
export interface SkasRunAnswer { rules: PolicyRule[]; readings: ClauseReading[] }

export interface SkasRun {
  /** The three PDF pages, rebuilt from the stored clause texts: page footers and the reference list included. */
  pages: string[];
  clausesV1: Clause[];
  clausesV2: Clause[];
  /** Version 1's rules after Prepare, with the bogus R5a step. */
  rulesV1: PolicyRule[];
  questionsV1: Question[];
  questionsV2: Question[];
  /** The first "policy answers" reply, for clause 2: an eligibility rule with no conditions. */
  answersClause2: SkasRunAnswer;
  /** The second "policy answers" reply, for clause 5: the deadline quote read as an agent-only step. */
  answersClause5: SkasRunAnswer;
  /** The "policy answers" reply that confirmed version 2, for clause 4: redeem read as counter-only. */
  answersClause4V2: SkasRunAnswer;
  /** The rereading of clauses 4 and 5 after the amendments were approved. */
  rereadV2: ReadingChunk;
  issues: SkasRunIssue[];
  /** The verdicts of the retest from version 1 to version 2. */
  issueOutcomes: IssueOutcome[];
}

/** The SKAS sample run's stored data. */
export const skasRun: SkasRun = {
  pages: [
    "GOVERNMENT OF SARAWAK STATE ECONOMIC PLANNING UNIT (UPEN SARAWAK) SARAWAK BASIC NECESSITIES CONTRIBUTION POLICY Sumbangan Keperluan Asas Sarawak (SKAS) — State Targeted Cost-of-Living Assistance Framework Issuing Authority Government of Sarawak / State Economic Planning Unit (UPEN Sarawak) Jurisdiction State of Sarawak Policy Classification State Targeted Social Assistance Policy Implementation Cycle 2026 Fiscal Year (Three-Phase Disbursement) Delivery Platform SPay Global (SarawakPay) Digital Wallet linked to SarawakID\n1. POLICY OBJECTIVE\nThe Sarawak Basic Necessities Contribution Policy (Sumbangan Keperluan Asas Sarawak, or SKAS) is\nestablished by the Government of Sarawak to alleviate the rising cost of living among lower-income\nSarawakian households, senior citizens, and single individuals. Assistance is delivered exclusively as cashless\ndigital vouchers restricted to the purchase of essential food and household necessities at registered retail\npremises within Sarawak [1].\nSarawak Basic Necessities Contribution Policy (SKAS) Page 1 of 3",
    "2. ELIGIBILITY CRITERIA\nEligibility is determined automatically using federal Sumbangan Tunai Rahmah (STR) 2026 recipient records,\nsubject strictly to all of the following state-level conditions [2]:\n1. Sarawakian Status and Residency: The recipient must be a Malaysian citizen holding a MyKad bearing\nthe “K” status (Anak Sarawak) and residing at an address within the State of Sarawak.\n2. Upstream Database Dependency: Recipients are identified solely from verified STR 2026 recipient lists.\nNo separate state application form or independent state appeal mechanism is opened outside the federal\nSTR registry.\n3. Category and Gross Monthly Income Thresholds:\nHousehold Category: Married couples, or single parents/widows/widowers/divorcees with qualifying\ndependents, earning a gross monthly household income of RM5,000 and below (no age limit).\nSenior Citizen Category: Single, widowed, or divorced individuals without qualifying children, aged\n60 years and above, earning a gross monthly income of RM5,000 and below.\nSingle Individual Category: Unmarried, widowed, or divorced individuals without qualifying\ndependents, aged 21 to 59 years (or aged 19 to 59 years for registered Persons with Disabilities /\nOKU), earning a gross monthly income of RM2,500 and below. Full-time students enrolled in public or\nprivate higher learning institutions (IPTA/IPTS) are excluded.\n3. ASSISTANCE RATES AND DISBURSEMENT SCHEDULE\nAnnual SKAS entitlements for the 2026 cycle are disbursed across three phases (every four months) directly\ninto the recipient's digital wallet [1] [2]:\nRecipient Category Gross Monthly\nIncome Cap Age / Status Requirement Total Annual\nEntitlement (2026)\nHousehold RM5,000 and below Married or single parent with\ndependents\nRM1,100\nSenior Citizen\n(Without Spouse)\nRM5,000 and below Aged 60 and above; no spouse or\nqualifying children\nRM600\nSingle Individual RM2,500 and below Aged 21–59 (OKU: 19–59); non-\nfull-time student\nRM375\nSarawak Basic Necessities Contribution Policy (SKAS) Page 2 of 3",
    "4. DELIVERY MECHANISM AND REDEMPTION RULES\n1. Mandatory Digital Identity and Wallet: Eligible recipients must possess an active SarawakID account\nlinked to a verified SPay Global mobile application account to complete the mandatory one-time eligibility\nacknowledgement and receive funds [2].\n2. Cashless Restriction: SKAS credits cannot be withdrawn as physical cash or transferred to bank accounts.\n3. Registered Merchant Restriction: Vouchers may only be redeemed for approved basic food and\nhousehold necessities (such as rice, sugar, cooking oil, and essential groceries) at retail merchants formally\nregistered on the SPay Global network.\n5. EXCLUSIONS, EXPIRY, AND GOVERNANCE\n1. Annual Expiry: Recipients must complete account acknowledgement and utilise their allocated SKAS\ncredits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited.\n2. Non-Transferability: Entitlements are strictly non-transferable and tied to the verified MyKad “K” holder.\n3. Excluded Residents: Low-income residents living in Sarawak who do not hold a “K”-status MyKad,\ncitizens not captured in the upstream federal STR database, and residents unable to maintain a SarawakID-\nlinked SPay Global account are ineligible to claim benefits under this policy.\nREFERENCES\n1. Unit Komunikasi Awam Sarawak (UKAS). (2026, March 7). Kerajaan Sarawak Lancar SKAS 2026, Peruntuk RM640\nJuta Bantu Rakyat. Official Portal of the Sarawak Public Communication Unit.\nhttps://ukas.sarawak.gov.my/web/subpage/news_view/35564\n2. Government of Sarawak. (2026). Sumbangan Keperluan Asas Sarawak (SKAS) — Eligibility Verification and Official\nProgramme Guidelines. Official Portal of the Sarawak Government.\nhttps://ismonline.sarawak.gov.my/ism/projects/skas/check_eligibility_public/\nSarawak Basic Necessities Contribution Policy (SKAS) Page 3 of 3"
  ],
  clausesV1: [
    {
      id: "1",
      page: 1,
      text: "1. POLICY OBJECTIVE\nThe Sarawak Basic Necessities Contribution Policy (Sumbangan Keperluan Asas Sarawak, or SKAS) is\nestablished by the Government of Sarawak to alleviate the rising cost of living among lower-income\nSarawakian households, senior citizens, and single individuals. Assistance is delivered exclusively as cashless\ndigital vouchers restricted to the purchase of essential food and household necessities at registered retail\npremises within Sarawak [1].\nSarawak Basic Necessities Contribution Policy (SKAS) Page 1 of 3",
      heading: "GOVERNMENT OF SARAWAK STATE ECONOMIC PLANNING UNIT (UPEN SARAWAK) SARAWAK BASIC NECESSITIES CONTRIBUTION POLICY Sumbangan Keperluan Asas Sarawak (SKAS) — State Targeted Cost-of-Living Assistance Framework Issuing Authority Government of Sarawak / State Economic Planning Unit (UPEN Sarawak) Jurisdiction State of Sarawak Policy Classification State Targeted Social Assistance Policy Implementation Cycle 2026 Fiscal Year (Three-Phase Disbursement) Delivery Platform SPay Global (SarawakPay) Digital Wallet linked to SarawakID"
    },
    {
      id: "2",
      page: 2,
      text: "2. ELIGIBILITY CRITERIA\nEligibility is determined automatically using federal Sumbangan Tunai Rahmah (STR) 2026 recipient records,\nsubject strictly to all of the following state-level conditions [2]:\n1. Sarawakian Status and Residency: The recipient must be a Malaysian citizen holding a MyKad bearing\nthe “K” status (Anak Sarawak) and residing at an address within the State of Sarawak.\n2. Upstream Database Dependency: Recipients are identified solely from verified STR 2026 recipient lists.\nNo separate state application form or independent state appeal mechanism is opened outside the federal\nSTR registry."
    },
    {
      id: "3",
      page: 2,
      text: "3. Category and Gross Monthly Income Thresholds:\nHousehold Category: Married couples, or single parents/widows/widowers/divorcees with qualifying\ndependents, earning a gross monthly household income of RM5,000 and below (no age limit).\nSenior Citizen Category: Single, widowed, or divorced individuals without qualifying children, aged\n60 years and above, earning a gross monthly income of RM5,000 and below.\nSingle Individual Category: Unmarried, widowed, or divorced individuals without qualifying\ndependents, aged 21 to 59 years (or aged 19 to 59 years for registered Persons with Disabilities /\nOKU), earning a gross monthly income of RM2,500 and below. Full-time students enrolled in public or\nprivate higher learning institutions (IPTA/IPTS) are excluded.\n3. ASSISTANCE RATES AND DISBURSEMENT SCHEDULE\nAnnual SKAS entitlements for the 2026 cycle are disbursed across three phases (every four months) directly\ninto the recipient's digital wallet [1] [2]:\nRecipient Category Gross Monthly\nIncome Cap Age / Status Requirement Total Annual\nEntitlement (2026)\nHousehold RM5,000 and below Married or single parent with\ndependents\nRM1,100\nSenior Citizen\n(Without Spouse)\nRM5,000 and below Aged 60 and above; no spouse or\nqualifying children\nRM600\nSingle Individual RM2,500 and below Aged 21–59 (OKU: 19–59); non-\nfull-time student\nRM375\nSarawak Basic Necessities Contribution Policy (SKAS) Page 2 of 3"
    },
    {
      id: "4",
      page: 3,
      text: "4. DELIVERY MECHANISM AND REDEMPTION RULES\n1. Mandatory Digital Identity and Wallet: Eligible recipients must possess an active SarawakID account\nlinked to a verified SPay Global mobile application account to complete the mandatory one-time eligibility\nacknowledgement and receive funds [2].\n2. Cashless Restriction: SKAS credits cannot be withdrawn as physical cash or transferred to bank accounts.\n3. Registered Merchant Restriction: Vouchers may only be redeemed for approved basic food and\nhousehold necessities (such as rice, sugar, cooking oil, and essential groceries) at retail merchants formally\nregistered on the SPay Global network."
    },
    {
      id: "5",
      page: 3,
      text: "5. EXCLUSIONS, EXPIRY, AND GOVERNANCE\n1. Annual Expiry: Recipients must complete account acknowledgement and utilise their allocated SKAS\ncredits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited.\n2. Non-Transferability: Entitlements are strictly non-transferable and tied to the verified MyKad “K” holder.\n3. Excluded Residents: Low-income residents living in Sarawak who do not hold a “K”-status MyKad,\ncitizens not captured in the upstream federal STR database, and residents unable to maintain a SarawakID-\nlinked SPay Global account are ineligible to claim benefits under this policy.\nREFERENCES\n1. Unit Komunikasi Awam Sarawak (UKAS). (2026, March 7). Kerajaan Sarawak Lancar SKAS 2026, Peruntuk RM640\nJuta Bantu Rakyat. Official Portal of the Sarawak Public Communication Unit.\nhttps://ukas.sarawak.gov.my/web/subpage/news_view/35564\n2. Government of Sarawak. (2026). Sumbangan Keperluan Asas Sarawak (SKAS) — Eligibility Verification and Official\nProgramme Guidelines. Official Portal of the Sarawak Government.\nhttps://ismonline.sarawak.gov.my/ism/projects/skas/check_eligibility_public/\nSarawak Basic Necessities Contribution Policy (SKAS) Page 3 of 3"
    }
  ],
  clausesV2: [
    {
      id: "1",
      page: 1,
      text: "1. POLICY OBJECTIVE\nThe Sarawak Basic Necessities Contribution Policy (Sumbangan Keperluan Asas Sarawak, or SKAS) is\nestablished by the Government of Sarawak to alleviate the rising cost of living among lower-income\nSarawakian households, senior citizens, and single individuals. Assistance is delivered exclusively as cashless\ndigital vouchers restricted to the purchase of essential food and household necessities at registered retail\npremises within Sarawak [1].\nSarawak Basic Necessities Contribution Policy (SKAS) Page 1 of 3",
      heading: "GOVERNMENT OF SARAWAK STATE ECONOMIC PLANNING UNIT (UPEN SARAWAK) SARAWAK BASIC NECESSITIES CONTRIBUTION POLICY Sumbangan Keperluan Asas Sarawak (SKAS) — State Targeted Cost-of-Living Assistance Framework Issuing Authority Government of Sarawak / State Economic Planning Unit (UPEN Sarawak) Jurisdiction State of Sarawak Policy Classification State Targeted Social Assistance Policy Implementation Cycle 2026 Fiscal Year (Three-Phase Disbursement) Delivery Platform SPay Global (SarawakPay) Digital Wallet linked to SarawakID"
    },
    {
      id: "2",
      page: 2,
      text: "2. ELIGIBILITY CRITERIA\nEligibility is determined automatically using federal Sumbangan Tunai Rahmah (STR) 2026 recipient records,\nsubject strictly to all of the following state-level conditions [2]:\n1. Sarawakian Status and Residency: The recipient must be a Malaysian citizen holding a MyKad bearing\nthe “K” status (Anak Sarawak) and residing at an address within the State of Sarawak.\n2. Upstream Database Dependency: Recipients are identified solely from verified STR 2026 recipient lists.\nNo separate state application form or independent state appeal mechanism is opened outside the federal\nSTR registry."
    },
    {
      id: "3",
      page: 2,
      text: "3. Category and Gross Monthly Income Thresholds:\nHousehold Category: Married couples, or single parents/widows/widowers/divorcees with qualifying\ndependents, earning a gross monthly household income of RM5,000 and below (no age limit).\nSenior Citizen Category: Single, widowed, or divorced individuals without qualifying children, aged\n60 years and above, earning a gross monthly income of RM5,000 and below.\nSingle Individual Category: Unmarried, widowed, or divorced individuals without qualifying\ndependents, aged 21 to 59 years (or aged 19 to 59 years for registered Persons with Disabilities /\nOKU), earning a gross monthly income of RM2,500 and below. Full-time students enrolled in public or\nprivate higher learning institutions (IPTA/IPTS) are excluded.\n3. ASSISTANCE RATES AND DISBURSEMENT SCHEDULE\nAnnual SKAS entitlements for the 2026 cycle are disbursed across three phases (every four months) directly\ninto the recipient's digital wallet [1] [2]:\nRecipient Category Gross Monthly\nIncome Cap Age / Status Requirement Total Annual\nEntitlement (2026)\nHousehold RM5,000 and below Married or single parent with\ndependents\nRM1,100\nSenior Citizen\n(Without Spouse)\nRM5,000 and below Aged 60 and above; no spouse or\nqualifying children\nRM600\nSingle Individual RM2,500 and below Aged 21–59 (OKU: 19–59); non-\nfull-time student\nRM375\nSarawak Basic Necessities Contribution Policy (SKAS) Page 2 of 3"
    },
    {
      id: "4",
      page: 3,
      text: "4. DELIVERY MECHANISM AND REDEMPTION RULES\n1. Mandatory Digital Identity and Wallet: Eligible recipients must possess an active SarawakID account linked to a verified SPay Global mobile application account to complete the mandatory one-time eligibility acknowledgement and receive funds. Recipients who are unable to complete the acknowledgement independently through the SPay Global mobile application may alternatively complete the acknowledgement in person at any designated SKAS assistance counter or authorised government service centre, with the assistance of a trained officer [2].\n2. Cashless Restriction: SKAS credits cannot be withdrawn as physical cash or transferred to bank accounts.\n3. Registered Merchant Restriction: Vouchers may only be redeemed for approved basic food and household necessities (such as rice, sugar, cooking oil, and essential groceries) at retail merchants formally registered on the SPay Global network."
    },
    {
      id: "5",
      page: 3,
      text: "5. EXCLUSIONS, EXPIRY, AND GOVERNANCE\n1. Annual Expiry: Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited. Acknowledgement may be completed via the SPay Global mobile application or, for recipients unable to use the application, in person at any designated SKAS assistance counter or authorised government service centre with the assistance of a trained officer.\n2. Non-Transferability: Entitlements are strictly non-transferable and tied to the verified MyKad \"K\" holder.\n3. Excluded Residents: Low-income residents living in Sarawak who do not hold a \"K\"-status MyKad, citizens not captured in the upstream federal STR database, and residents unable to maintain a SarawakID-linked SPay Global account are ineligible to claim benefits under this policy."
    }
  ],
  rulesV1: [
    {
      id: "R2b",
      clauseId: "2",
      quote: "Recipients are identified solely from verified STR 2026 recipient lists.",
      source: "document",
      kind: "list_required",
      appealAvailable: "unknown"
    },
    {
      id: "R3a",
      clauseId: "3",
      quote: "Household Category: Married couples, or single parents/widows/widowers/divorcees with qualifying dependents, earning a gross monthly household income of RM5,000 and below (no age limit).",
      source: "officer",
      kind: "eligibility",
      category: "Household - Married",
      conditions: [
        {
          field: "householdType",
          op: "in",
          values: [
            "married"
          ]
        },
        {
          field: "householdIncome",
          op: "<=",
          value: 5000
        }
      ]
    },
    {
      id: "R3a2",
      clauseId: "3",
      quote: "Household Category: Married couples, or single parents/widows/widowers/divorcees with qualifying dependents, earning a gross monthly household income of RM5,000 and below (no age limit).",
      source: "officer",
      kind: "eligibility",
      category: "Household - Single Parent or Widowed",
      conditions: [
        {
          field: "householdType",
          op: "in",
          values: [
            "single_parent",
            "widowed",
            "divorced"
          ]
        },
        {
          field: "eligibleChildren",
          op: ">=",
          value: 1
        },
        {
          field: "householdIncome",
          op: "<=",
          value: 5000
        }
      ]
    },
    {
      id: "R3b",
      clauseId: "3",
      quote: "Senior Citizen Category: Single, widowed, or divorced individuals without qualifying children, aged 60 years and above, earning a gross monthly income of RM5,000 and below.",
      source: "document",
      kind: "eligibility",
      category: "Senior Citizen",
      conditions: [
        {
          field: "householdType",
          op: "in",
          values: [
            "single",
            "widowed",
            "divorced"
          ]
        },
        {
          field: "age",
          op: ">=",
          value: 60
        },
        {
          field: "householdIncome",
          op: "<=",
          value: 5000
        },
        {
          field: "eligibleChildren",
          op: "==",
          value: 0
        }
      ]
    },
    {
      id: "R3c",
      clauseId: "3",
      quote: "Single Individual Category: Unmarried, widowed, or divorced individuals without qualifying dependents, aged 21 to 59 years (or aged 19 to 59 years for registered Persons with Disabilities / OKU), earning a gross monthly income of RM2,500 and below.",
      source: "document",
      kind: "eligibility",
      category: "Single Individual",
      conditions: [
        {
          field: "householdType",
          op: "in",
          values: [
            "single",
            "widowed",
            "divorced"
          ]
        },
        {
          field: "age",
          op: ">=",
          value: 21
        },
        {
          field: "age",
          op: "<=",
          value: 59
        },
        {
          field: "householdIncome",
          op: "<=",
          value: 2500
        },
        {
          field: "eligibleChildren",
          op: "==",
          value: 0
        }
      ]
    },
    {
      id: "R4a",
      clauseId: "4",
      quote: "Eligible recipients must possess an active SarawakID account linked to a verified SPay Global mobile application account to complete the mandatory one-time eligibility acknowledgement and receive funds",
      source: "document",
      kind: "step",
      stepName: "acknowledge",
      order: 1,
      channels: [
        "app"
      ],
      proxyAllowed: "unknown"
    },
    {
      id: "R4b",
      clauseId: "4",
      quote: "Vouchers may only be redeemed for approved basic food and household necessities (such as rice, sugar, cooking oil, and essential groceries) at retail merchants formally registered on the SPay Global network.",
      source: "document",
      kind: "step",
      stepName: "redeem",
      order: 2,
      channels: [
        "app"
      ],
      proxyAllowed: "unknown"
    },
    {
      id: "R5a",
      clauseId: "5",
      quote: "Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited.",
      source: "officer",
      kind: "step",
      stepName: "acknowledge",
      order: 1,
      channels: [
        "agent"
      ],
      proxyAllowed: "unknown"
    },
    {
      id: "R5c",
      clauseId: "5",
      quote: "Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited.",
      source: "officer",
      kind: "deadline",
      stepName: "acknowledge",
      lateOutcome: "unknown"
    }
  ],
  questionsV1: [
    {
      id: "Q1",
      clauseId: "2",
      text: "We couldn't match our reading of clause 2 to its words. What does it require?",
      answer: {
        kind: "not_sure"
      }
    },
    {
      id: "Q2",
      clauseId: "3",
      text: "For the Single Individual Category, the clause says individuals may be aged 19–59 if registered as Persons with Disabilities (OKU), but does not specify a minimum age for non-disabled individuals—should the system enforce the 21-year minimum only for non-disabled individuals and 19-year minimum for OKU individuals, or is a single age threshold intended?",
      proposedReading: "Single individuals aged 21–59 (or 19–59 if registered disabled) with zero eligible children and earning RM2,500 or less per month are eligible.",
      answer: {
        kind: "confirm"
      }
    },
    {
      id: "Q3",
      clauseId: "3",
      text: "The Household Category mentions 'qualifying dependents' but does not define what constitutes a qualifying dependent—should the rule require at least one eligible child, or is 'qualifying dependents' a broader category that the system cannot determine from this clause alone?",
      proposedReading: "The rule assumes that married couples or single parents/widows/widowers/divorcees must have at least one dependent, but 'qualifying dependent' is not defined in the clause.",
      answer: {
        kind: "clarify",
        text: "Married couples qualify with or without children. Single parents, widows, widowers and divorcees qualify for the Household Category only if they have at least one dependent child. Full-time students at IPTA or IPTS are excluded from the Single Individual Category."
      }
    },
    {
      id: "Q4",
      clauseId: "5",
      text: "Clause 5.1 states that if recipients do not 'utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026), unutilised balances are forfeited'—should a recipient who acknowledges the account but does not spend the credits by mid-December 2026 be excluded from future SKAS cycles, or only lose the unused balance for 2026?",
      proposedReading: "Recipients must acknowledge their account and spend credits by mid-December 2026, or they lose eligibility entirely (excluded).",
      answer: {
        kind: "clarify",
        text: "Missing the mid-December 2026 deadline only forfeits the unused 2026 balance. It does not exclude the person from future SKAS cycles. A person who has not acknowledged the account by the deadline receives no 2026 credits."
      }
    }
  ],
  questionsV2: [
    {
      id: "Q1",
      clauseId: "4",
      text: "In Clause 4.1, when it says recipients may complete acknowledgement 'with the assistance of a trained officer' at a counter or service centre, does this mean someone else (such as a family member) can submit the acknowledgement on behalf of the recipient, or must the recipient be physically present?",
      proposedReading: "We read this as: proxy completion is allowed (someone else can do it for them).",
      answer: {
        kind: "clarify",
        text: "The recipient must attend the counter in person. A trained officer helps them complete the acknowledgement. Someone else, such as a family member, cannot complete it on their behalf."
      }
    }
  ],
  answersClause2: {
    rules: [
      {
        id: "R2a",
        clauseId: "2",
        quote: "The recipient must be a Malaysian citizen holding a MyKad bearing the \"K\" status (Anak Sarawak) and residing at an address within the State of Sarawak.",
        source: "officer",
        kind: "eligibility",
        category: "K-status Sarawakian",
        conditions: []
      },
      {
        id: "R2b",
        clauseId: "2",
        quote: "Recipients are identified solely from verified STR 2026 recipient lists.",
        source: "document",
        kind: "list_required",
        appealAvailable: false
      }
    ],
    readings: [
      {
        clauseId: "2",
        status: "rule",
        plainSummary: "The person must be a Malaysian citizen with a K-status MyKad (Anak Sarawak), live at an address in Sarawak, and be on the verified STR 2026 recipient list; there is no separate state application or state appeal outside the federal STR registry.",
        quotes: [
          "The recipient must be a Malaysian citizen holding a MyKad bearing the \"K\" status (Anak Sarawak) and residing at an address within the State of Sarawak.",
          "Recipients are identified solely from verified STR 2026 recipient lists.",
          "No separate state application form or independent state appeal mechanism is opened outside the federal STR registry."
        ],
        ruleIds: [
          "R2a",
          "R2b"
        ]
      }
    ]
  },
  answersClause5: {
    rules: [
      {
        id: "R5a",
        clauseId: "5",
        quote: "Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited.",
        source: "document",
        kind: "step",
        stepName: "acknowledge",
        order: 1,
        channels: [
          "agent"
        ],
        proxyAllowed: "unknown"
      },
      {
        id: "R5c",
        clauseId: "5",
        quote: "Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited.",
        source: "document",
        kind: "deadline",
        stepName: "acknowledge",
        lateOutcome: "unknown"
      }
    ],
    readings: [
      {
        clauseId: "5",
        status: "rule",
        plainSummary: "Recipients must acknowledge their account by mid-December 2026 to receive 2026 credits; unused credits are forfeited but do not exclude the person from future SKAS cycles.",
        quotes: [
          "Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited."
        ],
        ruleIds: [
          "R5a",
          "R5c"
        ]
      }
    ]
  },
  answersClause4V2: {
    rules: [
      {
        id: "R4a",
        clauseId: "4",
        quote: "Eligible recipients must possess an active SarawakID account linked to a verified SPay Global mobile application account to complete the mandatory one-time eligibility acknowledgement and receive funds. Recipients who are unable to complete the acknowledgement independently through the SPay Global mobile application may alternatively complete the acknowledgement in person at any designated SKAS assistance counter or authorised government service centre, with the assistance of a trained officer",
        source: "document",
        kind: "step",
        stepName: "acknowledge",
        order: 1,
        channels: [
          "app",
          "counter",
          "agent"
        ],
        proxyAllowed: false
      },
      {
        id: "R4b",
        clauseId: "4",
        quote: "Vouchers may only be redeemed for approved basic food and household necessities (such as rice, sugar, cooking oil, and essential groceries) at retail merchants formally registered on the SPay Global network",
        source: "document",
        kind: "step",
        stepName: "redeem",
        order: 2,
        channels: [
          "counter"
        ],
        proxyAllowed: "unknown"
      },
      {
        id: "R4c",
        clauseId: "4",
        quote: "SKAS credits cannot be withdrawn as physical cash or transferred to bank accounts",
        source: "document",
        kind: "list_required",
        appealAvailable: "unknown"
      }
    ],
    readings: [
      {
        clauseId: "4",
        status: "rule",
        plainSummary: "Recipients must acknowledge eligibility through SPay Global, in person at a counter, or at a government service centre with officer assistance, and can only redeem vouchers for approved essentials at registered merchants.",
        quotes: [
          "Eligible recipients must possess an active SarawakID account linked to a verified SPay Global mobile application account to complete the mandatory one-time eligibility acknowledgement",
          "Recipients who are unable to complete the acknowledgement independently through the SPay Global mobile application may alternatively complete the acknowledgement in person at any designated SKAS assistance counter or authorised government service centre, with the assistance of a trained officer",
          "SKAS credits cannot be withdrawn as physical cash or transferred to bank accounts",
          "Vouchers may only be redeemed for approved basic food and household necessities (such as rice, sugar, cooking oil, and essential groceries) at retail merchants formally registered on the SPay Global network"
        ],
        ruleIds: [
          "R4a",
          "R4b",
          "R4c"
        ]
      }
    ]
  },
  rereadV2: {
    readings: [
      {
        clauseId: "4",
        status: "rule",
        plainSummary: "Recipients must acknowledge eligibility through SPay Global, in person at a counter, or at a government service centre, and can only redeem vouchers for approved essentials at registered merchants.",
        quotes: [
          "Eligible recipients must possess an active SarawakID account linked to a verified SPay Global mobile application account to complete the mandatory one-time eligibility acknowledgement",
          "Recipients who are unable to complete the acknowledgement independently through the SPay Global mobile application may alternatively complete the acknowledgement in person at any designated SKAS assistance counter or authorised government service centre, with the assistance of a trained officer",
          "SKAS credits cannot be withdrawn as physical cash or transferred to bank accounts",
          "Vouchers may only be redeemed for approved basic food and household necessities (such as rice, sugar, cooking oil, and essential groceries) at retail merchants formally registered on the SPay Global network"
        ],
        ruleIds: [
          "R4a",
          "R4b",
          "R4c"
        ]
      },
      {
        clauseId: "5",
        status: "rule",
        plainSummary: "Recipients must acknowledge their account and use their credits before mid-December 2026, and cannot transfer entitlements to others.",
        quotes: [
          "Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited",
          "Acknowledgement may be completed via the SPay Global mobile application or, for recipients unable to use the application, in person at any designated SKAS assistance counter or authorised government service centre with the assistance of a trained officer",
          "Entitlements are strictly non-transferable and tied to the verified MyKad \"K\" holder"
        ],
        ruleIds: [
          "R5a",
          "R5b"
        ]
      }
    ],
    rules: [
      {
        id: "R4a",
        clauseId: "4",
        quote: "Eligible recipients must possess an active SarawakID account linked to a verified SPay Global mobile application account to complete the mandatory one-time eligibility acknowledgement and receive funds. Recipients who are unable to complete the acknowledgement independently through the SPay Global mobile application may alternatively complete the acknowledgement in person at any designated SKAS assistance counter or authorised government service centre, with the assistance of a trained officer",
        source: "document",
        kind: "step",
        stepName: "acknowledge",
        order: 1,
        channels: [
          "app",
          "counter",
          "agent"
        ],
        proxyAllowed: true
      },
      {
        id: "R4b",
        clauseId: "4",
        quote: "Vouchers may only be redeemed for approved basic food and household necessities (such as rice, sugar, cooking oil, and essential groceries) at retail merchants formally registered on the SPay Global network",
        source: "document",
        kind: "step",
        stepName: "redeem",
        order: 2,
        channels: [
          "counter"
        ],
        proxyAllowed: "unknown"
      },
      {
        id: "R4c",
        clauseId: "4",
        quote: "SKAS credits cannot be withdrawn as physical cash or transferred to bank accounts",
        source: "document",
        kind: "list_required",
        appealAvailable: "unknown"
      },
      {
        id: "R5a",
        clauseId: "5",
        quote: "Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited",
        source: "document",
        kind: "deadline",
        stepName: "acknowledge",
        lateOutcome: "excluded"
      },
      {
        id: "R5b",
        clauseId: "5",
        quote: "Recipients must complete account acknowledgement and utilise their allocated SKAS credits before the designated year-end deadline (mid-December 2026); unutilised balances are forfeited",
        source: "document",
        kind: "deadline",
        stepName: "redeem",
        lateOutcome: "excluded"
      }
    ],
    questions: [
      {
        id: "Q1",
        clauseId: "4",
        text: "In Clause 4.1, when it says recipients may complete acknowledgement 'with the assistance of a trained officer' at a counter or service centre, does this mean someone else (such as a family member) can submit the acknowledgement on behalf of the recipient, or must the recipient be physically present?",
        proposedReading: "We read this as: proxy completion is allowed (someone else can do it for them).",
        answer: {
          kind: "clarify",
          text: "Please clarify whether a third party can submit acknowledgement entirely on behalf of the recipient, or whether the recipient must be present."
        }
      }
    ]
  },
  issues: [
    {
      id: "CZ-001",
      key: "5:step:channel",
      kind: "no_route",
      severity: "critical",
      type: "confirmed",
      title: "No way to complete acknowledge without an agent",
      clauseId: "5",
      firstSeenVersion: 1,
      status: "fixed",
      history: [
        {
          version: 1,
          status: "new"
        },
        {
          version: 2,
          status: "fixed"
        }
      ],
      witnessCount: 0
    },
    {
      id: "CZ-002",
      key: "4:step:channel",
      kind: "no_route",
      severity: "critical",
      type: "confirmed",
      title: "No way to complete redeem without a counter",
      clauseId: "4",
      firstSeenVersion: 1,
      status: "open",
      history: [
        {
          version: 1,
          status: "new"
        },
        {
          version: 2,
          status: "open"
        }
      ],
      witnessCount: 9
    },
    {
      id: "CZ-003",
      key: "4:unclear:R4a",
      kind: "unclear_rule",
      severity: "medium",
      type: "confirmed",
      title: "Clause 4 doesn't say whether someone can act for the recipient",
      clauseId: "4",
      firstSeenVersion: 1,
      status: "fixed",
      history: [
        {
          version: 1,
          status: "new"
        },
        {
          version: 2,
          status: "fixed"
        }
      ],
      witnessCount: 0
    },
    {
      id: "CZ-004",
      key: "5:unclear:R5a",
      kind: "unclear_rule",
      severity: "medium",
      type: "confirmed",
      title: "Clause 5 doesn't say whether someone can act for the recipient",
      clauseId: "5",
      firstSeenVersion: 1,
      status: "fixed",
      history: [
        {
          version: 1,
          status: "new"
        },
        {
          version: 2,
          status: "fixed"
        }
      ],
      witnessCount: 0
    },
    {
      id: "CZ-005",
      key: "2:unclear:R2b",
      kind: "unclear_rule",
      severity: "medium",
      type: "confirmed",
      title: "Clause 2 leaves this rule unclear",
      clauseId: "2",
      firstSeenVersion: 1,
      status: "open",
      history: [
        {
          version: 1,
          status: "new"
        },
        {
          version: 2,
          status: "open"
        }
      ],
      witnessCount: 7
    },
    {
      id: "CZ-006",
      key: "4:judgement:R4a|incomeBand: below, ageBand: below, appAccess: not_usable, counterReachable: false, hasHelper: true, onRecipientList: true, actsOnDay: after_deadline|Can't use the app; Can't reach a counter; Has someone who can help; Acts after the deadline",
      kind: "unclear_rule",
      severity: "medium",
      type: "judgement",
      title: "Clause 4 can't decide this case: can't use the app, can't reach a counter, has someone who can help, acts after the deadline",
      clauseId: "4",
      firstSeenVersion: 1,
      status: "new",
      history: [
        {
          version: 1,
          status: "new"
        }
      ],
      witnessCount: 1
    },
    {
      id: "CZ-007",
      key: "4:judgement:R4a|incomeBand: below, ageBand: below, appAccess: not_usable, counterReachable: true, hasHelper: true, onRecipientList: true, actsOnDay: in_window|Can't use the app; Has someone who can help",
      kind: "unclear_rule",
      severity: "medium",
      type: "judgement",
      title: "Clause 4 can't decide this case: can't use the app, has someone who can help",
      clauseId: "4",
      firstSeenVersion: 1,
      status: "new",
      history: [
        {
          version: 1,
          status: "new"
        }
      ],
      witnessCount: 1
    },
    {
      id: "CZ-008",
      key: "5:judgement:R5a|incomeBand: below, ageBand: below, appAccess: usable, counterReachable: false, hasHelper: true, onRecipientList: true, actsOnDay: in_window|Can't reach a counter; Has someone who can help",
      kind: "unclear_rule",
      severity: "medium",
      type: "judgement",
      title: "Clause 5 can't decide this case: can't reach a counter, has someone who can help",
      clauseId: "5",
      firstSeenVersion: 1,
      status: "new",
      history: [
        {
          version: 1,
          status: "new"
        }
      ],
      witnessCount: 2
    },
    {
      id: "CZ-009",
      key: "5:judgement:R5a|incomeBand: below, ageBand: below, appAccess: usable, counterReachable: true, hasHelper: true, onRecipientList: true, actsOnDay: in_window|Has someone who can help",
      kind: "unclear_rule",
      severity: "medium",
      type: "judgement",
      title: "Clause 5 can't decide this case: has someone who can help",
      clauseId: "5",
      firstSeenVersion: 1,
      status: "new",
      history: [
        {
          version: 1,
          status: "new"
        }
      ],
      witnessCount: 12
    },
    {
      id: "CZ-010",
      key: "2:judgement:R2b|incomeBand: below, ageBand: below, appAccess: usable, counterReachable: true, hasHelper: true, onRecipientList: false, actsOnDay: in_window|Has someone who can help; Not on the recipient list",
      kind: "unclear_rule",
      severity: "medium",
      type: "judgement",
      title: "Clause 2 can't decide this case: has someone who can help, not on the recipient list",
      clauseId: "2",
      firstSeenVersion: 1,
      status: "new",
      history: [
        {
          version: 1,
          status: "new"
        }
      ],
      witnessCount: 2
    },
    {
      id: "CZ-011",
      key: "5:judgement:R5a|incomeBand: below, ageBand: above, appAccess: usable, counterReachable: true, hasHelper: true, onRecipientList: true, actsOnDay: in_window|Has someone who can help",
      kind: "unclear_rule",
      severity: "medium",
      type: "judgement",
      title: "Clause 5 can't decide this case: has someone who can help",
      clauseId: "5",
      firstSeenVersion: 1,
      status: "new",
      history: [
        {
          version: 1,
          status: "new"
        }
      ],
      witnessCount: 1
    },
    {
      id: "CZ-012",
      key: "4:unclear:R4b",
      kind: "unclear_rule",
      severity: "medium",
      type: "confirmed",
      title: "Clause 4 doesn't say whether someone can act for the recipient",
      clauseId: "4",
      firstSeenVersion: 2,
      status: "new",
      history: [
        {
          version: 2,
          status: "new"
        }
      ],
      witnessCount: 4
    }
  ],
  issueOutcomes: [
    {
      issueId: "CZ-001",
      severity: "critical",
      witnessesBefore: 15,
      witnessesAfter: 0,
      verdict: "fixed",
      basis: "barrier_gone"
    },
    {
      issueId: "CZ-002",
      severity: "critical",
      witnessesBefore: 5,
      witnessesAfter: 9,
      verdict: "open",
      basis: "barrier_persists"
    },
    {
      issueId: "CZ-003",
      severity: "medium",
      witnessesBefore: 4,
      witnessesAfter: 0,
      verdict: "fixed",
      basis: "barrier_gone"
    },
    {
      issueId: "CZ-004",
      severity: "medium",
      witnessesBefore: 20,
      witnessesAfter: 0,
      verdict: "fixed",
      basis: "barrier_gone"
    },
    {
      issueId: "CZ-005",
      severity: "medium",
      witnessesBefore: 7,
      witnessesAfter: 7,
      verdict: "open",
      basis: "barrier_persists"
    },
    {
      issueId: "CZ-006",
      severity: "medium",
      witnessesBefore: 0,
      witnessesAfter: 0,
      verdict: "unverified",
      basis: "needs_judgement"
    },
    {
      issueId: "CZ-007",
      severity: "medium",
      witnessesBefore: 0,
      witnessesAfter: 0,
      verdict: "unverified",
      basis: "needs_judgement"
    },
    {
      issueId: "CZ-008",
      severity: "medium",
      witnessesBefore: 0,
      witnessesAfter: 0,
      verdict: "unverified",
      basis: "needs_judgement"
    },
    {
      issueId: "CZ-009",
      severity: "medium",
      witnessesBefore: 0,
      witnessesAfter: 0,
      verdict: "unverified",
      basis: "needs_judgement"
    },
    {
      issueId: "CZ-010",
      severity: "medium",
      witnessesBefore: 0,
      witnessesAfter: 0,
      verdict: "unverified",
      basis: "needs_judgement"
    },
    {
      issueId: "CZ-011",
      severity: "medium",
      witnessesBefore: 0,
      witnessesAfter: 0,
      verdict: "unverified",
      basis: "needs_judgement"
    },
    {
      issueId: "CZ-012",
      severity: "medium",
      witnessesBefore: 0,
      witnessesAfter: 4,
      verdict: "new",
      basis: "new_barrier"
    }
  ]
};
