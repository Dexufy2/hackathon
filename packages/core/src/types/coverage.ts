// Shapes for coverage: the factors we vary, the pairs of levels we test, and how many we reached.

export type FactorKey = 'incomeBand' | 'ageBand' | 'appAccess' | 'counterReachable' | 'hasHelper' | 'onRecipientList' | 'actsOnDay' | 'state';

export interface Factor { key: FactorKey; levels: string[]; measurable: Record<string, boolean> }

export interface Situation { a: { factor: FactorKey; level: string }; b: { factor: FactorKey; level: string } }

export interface CoverageReport { total: number; covered: number; noData: number; uncovered: Situation[] }
