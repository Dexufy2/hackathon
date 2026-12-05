import { readFileSync } from 'node:fs';
import {
  PolicyModelSchema, splitClauses,
  type Clause, type ClauseReading, type PolicyModel, type PolicyRule, type Project, type Question,
} from '@civic/core';

// The reading a fresh upload gets in the e2e flows, in place of the real reading job (mockApi.ts serves it). The SKAS
// 2026 sample text is split by core's own splitClauses into its 13 clauses on two pages, read into a PolicyModel that
// core's schema checks, with two questions: one the reader proposes an answer for, one it doesn't.

export const FRESH_ID = 'p-e2e-fresh';
const SOURCE = new URL('../apps/api/fixtures/skas-2026/policy-source.txt', import.meta.url);
/** The sample's own PDF, used as the file the officer drops. Its upload is mocked, so it is never read. */
export const SAMPLE_PDF = new URL('../apps/api/fixtures/skas-2026/policy.pdf', import.meta.url);

type Status = ClauseReading['status'];
type PlainReading = { status: Status; summary: string; quote?: string };

/** What the mocked reader understood of each clause, in clause order. */
const READINGS: Record<string, PlainReading> = {
  '1': { status: 'no_rule', summary: 'Says what the aid is for.' },
  '2': { status: 'no_rule', summary: 'Recipients are Sarawakians who live in Sarawak.' },
  '3': { status: 'rule', summary: 'Only people on the STR 2026 list are paid.' },
  '4': { status: 'rule', summary: 'Households earning RM5,000 or less a month get RM1,100.' },
  '5': { status: 'rule', summary: 'Single people aged 21 to 59 earning RM2,500 or less get RM375.' },
  '6': { status: 'unclear', summary: 'Seniors without a spouse may get RM600; who counts as one is unclear.', quote: 'without eligible children' },
  '7': { status: 'rule', summary: 'No new applications or appeals are taken.' },
  '8': { status: 'no_rule', summary: 'Payment comes in three phases.' },
  '9': { status: 'rule', summary: 'Recipients need an active S Pay Global account.' },
  '10': { status: 'rule', summary: 'Recipients acknowledge the claim once in the app before mid-December.' },
  '11': { status: 'no_rule', summary: 'There are no fees.' },
  '12': { status: 'no_rule', summary: 'Bedridden recipients go to the Welfare Department.' },
  '13': { status: 'no_rule', summary: 'Lists where to get help.' },
};

const RULES: PolicyRule[] = [
  { id: 'R3', clauseId: '3', quote: 'Recipients are determined from Sumbangan Tunai Rahmah (STR) 2026 recipient data', source: 'document', kind: 'list_required', appealAvailable: 'unknown' },
  {
    id: 'R4', clauseId: '4', quote: 'monthly gross income RM5,000 or below', source: 'document', kind: 'eligibility', category: 'Household',
    conditions: [{ field: 'householdIncome', op: '<=', value: 5000 }, { field: 'householdType', op: 'in', values: ['married', 'single_parent', 'widowed', 'divorced'] }],
  },
  {
    id: 'R5', clauseId: '5', quote: 'monthly gross income RM2,500 or below', source: 'document', kind: 'eligibility', category: 'Single',
    conditions: [{ field: 'householdIncome', op: '<=', value: 2500 }, { field: 'age', op: '>=', value: 21 }, { field: 'age', op: '<=', value: 59 }],
  },
  { id: 'R7', clauseId: '7', quote: 'new applications or appeals are not accepted', source: 'document', kind: 'list_required', appealAvailable: false },
  { id: 'R9', clauseId: '9', quote: 'must have an active S Pay Global account', source: 'document', kind: 'step', stepName: 'Activate the account', order: 1, channels: ['app'], proxyAllowed: 'unknown' },
  { id: 'R10', clauseId: '10', quote: 'acknowledge the SKAS claim request once', source: 'document', kind: 'step', stepName: 'Acknowledge the claim', order: 2, channels: ['app'], proxyAllowed: 'unknown' },
  { id: 'R10b', clauseId: '10', quote: 'must be done before mid-December 2026', source: 'document', kind: 'deadline', stepName: 'Acknowledge the claim', lateOutcome: 'excluded' },
];

export const QUESTIONS: Question[] = [
  { id: 'Q1', clauseId: '6', text: 'Does "without eligible children" mean no children under 18, or no children at all?' },
  {
    id: 'Q2', clauseId: '10', text: 'What date does "before mid-December 2026" mean?',
    proposedReading: 'The acknowledgement must be done by 15 December 2026.',
  },
];

/** Splits the sample text into its two pages, cut before clause 8, as the sample PDF prints it. */
function samplePages(): string[] {
  const text = readFileSync(SOURCE, 'utf8');
  const cut = text.indexOf('8. Payment');
  return [text.slice(0, cut), text.slice(cut)];
}

/** Builds one clause's reading from the plain table above, linking its rules and quoting the words it relied on. */
function readingOf(clause: Clause): ClauseReading {
  const plain = READINGS[clause.id] ?? { status: 'no_rule', summary: '' };
  const rules = RULES.filter((rule) => rule.clauseId === clause.id);
  const quotes = [...rules.map((rule) => rule.quote), ...(plain.quote ? [plain.quote] : [])];
  return { clauseId: clause.id, status: plain.status, plainSummary: plain.summary, quotes, ruleIds: rules.map((rule) => rule.id) };
}

/** Reads the sample into a policy model with two open questions, checked against core's schema. */
export function freshModel(): PolicyModel {
  const clauses = splitClauses(samplePages());
  return PolicyModelSchema.parse({ family: 'household_cash_aid', clauses, readings: clauses.map(readingOf), rules: RULES, questions: QUESTIONS });
}

/** A new project as POST /api/projects answers, before any PDF. */
export function freshProject(): Project {
  return {
    id: FRESH_ID, name: 'skas-2026', createdAt: '2026-12-06T08:00:00.000Z', isExample: false,
    versions: [], suite: [], runs: [], issues: [], retests: [], aiLog: [], approvals: [],
  };
}
