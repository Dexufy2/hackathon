// Page 03 of How it works: the words, and the people in the landscape. Everyone shown is illustrative, and so is the
// change between before and after: the page shows the kind of difference a refined policy could make, not a measured
// outcome. Nine people stand in one row; three of them meet a barrier, each a different kind (digital, documentary,
// physical), and after refinement each barrier has been addressed.

export type Side = 'before' | 'after';
export type BarrierId = 'digital' | 'documents' | 'access';
export type PersonKind =
  | 'elderWoman' | 'worker' | 'farmer' | 'mother' | 'youngWoman' | 'father' | 'wheelchair' | 'elderMan' | 'caneUser';

export interface Barrier {
  id: BarrierId;
  /** Who meets it, for screen readers and the narrow-screen list. */
  role: string;
  before: string;
  after: string;
  detail: string;
}

export const barriers: Record<BarrierId, Barrier> = {
  digital: {
    id: 'digital',
    role: 'Older resident',
    before: 'Online forms only',
    after: 'Helped to apply in person',
    detail: 'An older resident cannot apply online; an officer helps her apply in person.',
  },
  documents: {
    id: 'documents',
    role: 'Working mother',
    before: 'Payslip required',
    after: 'Informal income accepted',
    detail: 'A mother with informal work has no payslip; other proof of income is accepted.',
  },
  access: {
    id: 'access',
    role: 'Wheelchair user',
    before: 'Stairs-only entrance',
    after: 'Step-free access',
    detail: 'A wheelchair user is stopped by stairs; a ramp gives a step-free way in.',
  },
};

export interface PersonSlot {
  kind: PersonKind;
  /** 0 stands at the front of the row, 2 furthest back. */
  depth: 0 | 1 | 2;
  barrier?: BarrierId;
}

/** Left to right, as the reference row: the people who meet a barrier stand first, fourth and seventh. */
export const people: readonly PersonSlot[] = [
  { kind: 'elderWoman', depth: 0, barrier: 'digital' },
  { kind: 'worker', depth: 2 },
  { kind: 'farmer', depth: 1 },
  { kind: 'mother', depth: 0, barrier: 'documents' },
  { kind: 'youngWoman', depth: 2 },
  { kind: 'father', depth: 1 },
  { kind: 'wheelchair', depth: 0, barrier: 'access' },
  { kind: 'elderMan', depth: 2 },
  { kind: 'caneUser', depth: 1 },
];

export const eyebrow = '03 / Human impact';
export const headline = { lead: 'From intelligence', emphasis: 'to impact.' };
export const subtitle = 'Real data. Advanced AI. Better outcomes for the people who matter.';

export const sides: Record<Side, { label: string; statement: string; note: string }> = {
  after: { label: 'After policy refinement', statement: 'More inclusive policies.', note: 'Illustrative potential impact' },
  before: { label: 'Before policy refinement', statement: 'Unseen barriers.', note: 'Illustrative scenario' },
};
export const honesty = 'Illustrative potential impact. Not measured real-world outcomes.';

export const equation = [
  { term: 'Mathematics', line: 'Who needs help.' },
  { term: 'Artificial intelligence', line: 'What stands in their way.' },
  { term: 'Civic Zero', line: 'Policies that work for people.' },
] as const;
