// Page 02 of How it works: what the AI does in a test run. The headings follow the owner's reference ("AI Swarm",
// "Intelligent AI"); every figure and caption under them is read from the code that runs a test, and each names the
// file it comes from. Nothing on the page calls a model: it is an architecture demonstration of one test run.
//
//   100  apps/api/src/features/testRuns/roundCitizens.ts   round 1: generateStratifiedCitizens({ count: 100 })
//   10   apps/api/src/services/ai/citizenSimulator.ts      BATCH_SIZE = 10 citizens per Nova 2 Lite call, at most 3 at a time
//   12   apps/api/src/services/ai/testArchitect.ts         MAX_CITIZENS = 12 edge cases per architect call
//   3    apps/api/src/features/testRuns/testRunLoop.ts     MAX_ROUNDS = 3: round 1 is code, rounds 2 and 3 ask the architect
//   6    apps/api/src/features/testRuns/testRunLoop.ts     JUDGE_LIMIT = 6 unclear cases judged per run
//   10,000 packages/core/src/utils/populationImpact.ts     DEFAULT_MICROSIM_COUNT, the population impact projection
//
// So "100 AI Swarm" is 100 synthetic citizens, not 100 agents, and "24 Intelligent AI" is up to 24 edge cases that one
// model proposes, not 24 models. The captions say so wherever the headings appear.

export const SEEDED_CITIZENS = 100;
export const SIMULATION_BATCH = 10;
export const SIMULATION_CONCURRENCY = 3;
export const EDGE_CASES_PER_ROUND = 12;
export const EDGE_ROUNDS = [2, 3] as const;
export const EDGE_CASES = EDGE_CASES_PER_ROUND * EDGE_ROUNDS.length;
export const JUDGE_LIMIT = 6;

export type Layer = 'citizens' | 'edges';

/** Which part of the landscape a step or layer lights. Everything else dims while it is shown. */
export type Part =
  | 'inputs' | 'citizens' | 'edges' | 'findings' | 'unclear'
  | 'stream:inputs' | 'stream:swarm' | 'stream:findings';

/** Where the camera rests: the whole landscape, or one station brought closer. */
export type Focus = 'all' | 'inputs' | 'citizens' | 'edges' | 'findings';

export interface LayerContent {
  id: Layer;
  /** The column's eyebrow, "01 / BREADTH". */
  index: string;
  kicker: string;
  figure: string;
  name: string;
  tagline: string;
  /** What the figure counts in the code, under the reference's heading. */
  caption: string;
  purposeTitle: string;
  purpose: string;
  focus: Focus;
  parts: readonly Part[];
}

export const layers: readonly LayerContent[] = [
  {
    id: 'citizens',
    index: '01',
    kicker: 'Breadth',
    figure: String(SEEDED_CITIZENS),
    name: 'AI Swarm',
    tagline: 'Explore possibilities.',
    caption: 'Seeded citizens, round 1',
    purposeTitle: 'Cover the population.',
    purpose: 'Round 1: 100 citizens seeded from OpenDOSM. Nova 2 Lite writes their lives; rules decide.',
    focus: 'citizens',
    parts: ['inputs', 'stream:inputs', 'citizens'],
  },
  {
    id: 'edges',
    index: '02',
    kicker: 'Depth',
    figure: String(EDGE_CASES),
    name: 'Intelligent AI',
    tagline: 'Investigate deeply.',
    caption: 'Up to 12 edge cases a round',
    purposeTitle: 'Find the rare cases.',
    purpose: 'Rounds 2 and 3: up to 12 edge cases each from Claude Sonnet 4.6, tested by the same rules.',
    focus: 'edges',
    parts: ['citizens', 'stream:swarm', 'edges'],
  },
];

export const overview = {
  title: 'Discover blind spots.',
  purpose: 'Identify potential unintended consequences.',
  caption: 'AI widens the test; only the rules decide.',
};

export interface Step {
  title: string;
  /** Who does the step: a model on Amazon Bedrock, or code. */
  model: string;
  purpose: string;
  focus: Focus;
  parts: readonly Part[];
  /** The landscape's activation for this step, played once when the step is chosen. */
  play: 'read' | 'seed' | 'rules' | 'simulate' | 'edges' | 'review' | 'findings';
}

export const steps: readonly Step[] = [
  {
    title: 'Read the policy',
    model: 'Claude Haiku 4.5',
    purpose: 'Reads each clause into rules. An officer confirms them before any test.',
    focus: 'inputs',
    parts: ['inputs'],
    play: 'read',
  },
  {
    title: 'Seed 100 citizens',
    model: 'Code, no AI',
    purpose: 'Draws 100 synthetic citizens from OpenDOSM figures, state by state.',
    focus: 'citizens',
    parts: ['inputs', 'stream:inputs', 'citizens'],
    play: 'seed',
  },
  {
    title: 'Apply the rules',
    model: 'Code, no AI',
    purpose: 'Walks every citizen through the rules: the only step that decides who qualifies.',
    focus: 'citizens',
    parts: ['inputs', 'stream:inputs', 'citizens'],
    play: 'rules',
  },
  {
    title: 'Simulate their lives',
    model: 'Amazon Nova 2 Lite',
    purpose: 'Adds circumstances in 10 calls of 10, 3 at a time. Outcomes stay fixed.',
    focus: 'citizens',
    parts: ['citizens'],
    play: 'simulate',
  },
  {
    title: 'Propose edge cases',
    model: 'Claude Sonnet 4.6',
    purpose: 'Up to 12 edge cases a round, rounds 2 and 3. Code builds and tests them.',
    focus: 'edges',
    parts: ['citizens', 'stream:swarm', 'edges'],
    play: 'edges',
  },
  {
    title: 'Review unclear cases',
    model: 'Claude Haiku 4.5',
    purpose: 'Gives a view on up to 6 unclear cases. The outcome goes to an officer.',
    focus: 'all',
    parts: ['unclear', 'stream:findings', 'findings'],
    play: 'review',
  },
  {
    title: 'Group the findings',
    model: 'Code, no AI',
    purpose: 'Groups every journey into issues and projects the impact on 10,000 profiles.',
    focus: 'findings',
    parts: ['edges', 'stream:findings', 'findings'],
    play: 'findings',
  },
];
