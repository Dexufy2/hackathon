# Civic Zero Stage 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local web app where a Malaysian policy officer uploads a draft aid policy as a PDF, checks how the AI read it, tests it against synthetic citizens grounded in DOSM data or their own list, investigates who gets blocked and why, fixes clauses, and replays the same citizens to catch fixes that work and side effects that hurt.

**Architecture:** npm workspaces monorepo. `packages/core` holds every rule that decides an outcome: types, schemas, clause splitting, the rules engine, coverage, issue grouping and retest comparison. It is pure TypeScript with no AI and no I/O, so results are repeatable. `apps/api` is a Hono server on Node that reads PDFs, calls Amazon Bedrock through the `civic-zero` SSO profile, runs long jobs in the background and streams progress over Server-Sent Events, and stores each project as one JSON file. `apps/web` is React and Vite. Everything runs on the laptop now. The same Hono app can later be wrapped for AWS Lambda without code changes.

**Tech Stack:** Node 22, TypeScript strict, npm workspaces, Vitest, Zod 4 with native `z.toJSONSchema`, Hono 4 with `@hono/node-server`, `@aws-sdk/client-bedrock-runtime` and `@aws-sdk/credential-providers`, `unpdf`, React 19, Vite, React Router, TanStack Query, Tailwind CSS 4, shadcn/ui on Radix, ESLint with `eslint-plugin-import` for layer boundaries.

**Spec:** `E:\Document\Hackathon\Civic_Zero_Stage_2_Master_Plan.md` is the vision. Section 1 of this plan, Locked Decisions, records what was agreed on 5 December 2026 and wins wherever the two differ.

## Before You Start

The coding session has no memory of the planning chat. Everything it needs is in this file, the master plan, and these ready-made fixtures:

- `apps/api/fixtures/skas-2026/policy.pdf`: the demo policy. 13 numbered clauses over 2 pages, with clause 8 starting page 2.
- `apps/api/fixtures/skas-2026/policy-source.txt`: the same text as plain text, from the Stage 1 PartyRock app.
- `apps/api/fixtures/scanned.pdf`: an image-only PDF with no extractable text, for the scanned-PDF test.

Check these on the laptop before Task 1:

1. `node -v` shows v22 or newer.
2. `aws sso login --profile civic-zero` succeeds. The login lasts a few hours; repeat it when Bedrock calls start failing with `auth_expired`.
3. The Sonnet 4.6 test in Task 8 Step 5 decides whether the reasoning tier uses Sonnet or falls back to Haiku.
4. Internet access works for `npm install` and `api.data.gov.my`.
5. For Tasks 17 and 23: `npx playwright install chromium`.

If the `superpowers` skills named in the header are not available, follow the tasks in order and tick each step.

## Global Constraints

- PDF is the only upload format. Text PDFs only; a PDF with no extractable text gets a friendly message and no AI call.
- Region `ap-southeast-5`. Credentials come from the AWS profile named in `AWS_PROFILE`, default `civic-zero`. No access keys anywhere, ever.
- Models: reading, planning, fixes and report use `global.anthropic.claude-sonnet-4-6`. Citizen judgement and "Ask about this issue" use `global.anthropic.claude-haiku-4-5-20251001-v1:0`. Both IDs live only in `apps/api/src/config/env.ts`.
- Never send `temperature` or `topP` to Bedrock. Send `maxTokens` only.
- Every AI output is saved in the project's `aiLog` with model, tokens, latency and estimated cost. Retests never call the AI; they replay saved data through `packages/core`.
- The AI never decides an outcome. Outcomes come only from `runJourney` in `packages/core`. The AI may only raise "Needs your judgement" issues.
- Raw rows from a private CSV never go to Bedrock. Only counts and rule text do.
- Test runs: at most 3 rounds; round 1 is code-generated; rounds 2 and 3 add at most 12 AI-proposed citizens each. Bedrock calls run at most 3 at a time. A run stops at USD 1.00 estimated cost.
- Local ports: API `8787`, web `5173`.
- UI copy is plain English, sentence case, active voice. The words in the table below are the only names the UI uses.

| Concept | UI word | Never show |
|---|---|---|
| vulnerability | Issue | vulnerability |
| regression | Side effect of your change | regression |
| adversarial case | Edge case | adversarial |
| coverage | What we tested, situations tested | coverage ledger |
| remediation, persistence | Fixed, Still fixed | remediation, persistence |
| outcome `route_open` | Can claim | route open |
| outcome `blocked` | Blocked | |
| outcome `excluded` | Not covered by this policy | ineligible |
| outcome `unknown` | Unknown | |
| fact source `data` | From data | observed |
| fact source `assumed` | Assumed for this test | hypothetical |
| fact source `unknown` | Unknown | |

- Quoted policy text always looks clearly different from the app's own words and always shows its clause number.
- Status is never shown by colour alone: every outcome and severity carries an icon and a word.

## Review Focus

1. **A scanned or image-only PDF.** The officer expects a clear "This PDF looks like a scan" message, not an empty reading. Test lives in Task 9.
2. **The AI skips clauses, invents a clause number, or misquotes.** The officer expects missing clauses to be re-read automatically and, if still missing after one retry, shown as "Couldn't read, check this clause yourself", with Confirm locked until each is marked. Tests in Tasks 3 and 9.
3. **The SSO login expires in the middle of a run.** The officer expects the run to stop as "Incomplete", keep what finished, and show "Your AWS sign-in has expired. Run `aws sso login --profile civic-zero`, then press Resume." Test in Task 8.
4. **Bedrock throttles.** The officer expects a slower run, not a failed one: the SDK retries, and a round that still fails ends that round early and says so. Test in Task 8.
5. **A messy private CSV.** Values like `RM 4,200`, `Ya`, `Tidak`, `yes`, blank cells. The officer expects them normalised, and rows that still fail listed with row numbers, never silently dropped. Test in Task 10.

---

## Section 1: Locked Decisions

These replace the "pending" items in the master plan.

**Policy family.** One family: household cash aid. Rules use the fixed format in Task 2. A clause that does not fit the format is marked "No rule needed" or "Unclear", never forced.

**Reading a PDF.**
1. `unpdf` extracts text per page.
2. `splitClauses` splits it into numbered clauses by code.
3. The AI reads clauses in chunks of at most 12 and must answer for every clause ID with a status: `rule`, `no_rule` or `unclear`, plus exact quotes.
4. `checkReading` confirms every clause was answered, no unknown IDs exist and every quote appears word for word.
5. Missing clauses are re-asked once.
6. The officer answers every question, then presses Confirm, which creates Version 1.

**Citizen facts.** Fixed keys, listed in Task 2. Each fact has a source: `data`, `assumed` or `unknown`. Code assigns `data`; the AI can never mark a fact `data`. Labels such as "Can't use the app" are generated by code from facts.

**Outcomes.** `route_open`, `blocked`, `excluded`, `unknown`. An `unknown` records its cause: `citizen_fact`, meaning a data gap, or `policy_unclear`, meaning the rule itself has an unknown field.

**One issue** = one clause plus one failed requirement. The key is `${clauseId}:${requirement}`. Citizens are witnesses. Every issue keeps its witnesses.

**Severity**, computed by `severityFor` in core:
- **Critical:** a citizen who qualifies has no route at all. Kind `no_route`.
- **Medium:** the outcome depends on a rule the policy leaves unclear. Kind `unclear_rule`.
- **Low:** an unclear clause that changes no outcome. Kind `wording`.

**Issue types.** `confirmed`: produced by `runJourney`, replayable. `judgement`: raised by the AI about an `unknown` outcome or an unusual situation; shown as "Needs your judgement".

**Coverage.** A factor catalogue built by code from the confirmed rules. A situation is one pair of levels from two different factors. Coverage = situations exercised by at least one citizen ÷ all situations. Situations whose levels can't be measured are counted separately as "No data".

**Rounds.**
1. Round 1: a pairwise covering array from `generatePairwise`, turned into citizens by code.
2. Rounds 2 and 3: the AI Test Architect proposes edge cases for uncovered situations and unusual stories.
3. Stop when every situation is covered after round 2, or after round 3, or at the cost cap.

**Statuses.** `open`, `fixed`, `reopened`, `new`. `fixed` needs a replay showing every witness no longer blocked by that key, plus the officer pressing "Mark as fixed".

**Change intent.** When creating a new version, the officer picks one or more: `add_route`, `change_eligibility`, `clarify_wording`. A citizen who moves from `route_open` to `excluded` counts as a side effect unless `change_eligibility` was picked; then it shows as "Intended change" and still needs approval.

**Impact numbers.**
- **Public mode:** for each selected state, the share of households under the income line comes from DOSM percentile bins as a lower and upper bound, plus the household count. These are shown as "About 4 in 10 households in Sarawak qualify on income" with the range underneath.
- **Private mode:** exact counts of rows per outcome.
- Test-citizen counts are never shown as population estimates.

**Repeatability and demo.** Every AI output is stored. The SKAS 2026 example project ships with its stored AI outputs, so "Open the example" works without Bedrock and gives the same result every time.

---

## Section 2: UX Requirements

The look and the screen layouts are open: the coding session designs them, using the process below. This section only fixes product rules. Every screen must follow them, whatever it looks like.

**Who uses it.** A programme officer at a state welfare department or a federal agency. They read policy text all day and must defend decisions to a director. The app's job: show, with evidence, who a draft policy leaves without a route, and prove a fix worked. Design brief in one line: a clean, calm, friendly tool for government officers, not a government portal.

**Design process for the coding session.**
1. Before styling anything in Task 16, propose a short design direction: a palette of 4 to 6 named colours, typefaces and their roles, and the overall app layout. Show it to the team and wait for approval.
2. Before building each screen in Tasks 17 to 22, show a quick layout sketch of that screen and wait for approval.
3. Do not copy the Stage 1 PartyRock app. Its stacked widgets only showed the logic flow; this is a working app with real screens.
4. After each screen works, run the Impeccable skill's critique, audit and polish on it, if the skill is available.
5. Check every screen in a full laptop window and a smaller one, with keyboard focus visible on every control.

**Rules every screen must follow.**
1. **Steps.** The 7 steps, Prepare, Population, Test, Issues, Refine, Retest and Report, are always visible in this order, each marked done, current, ready or locked. A locked step says in one line what unlocks it.
2. **Policy text.** Quoted policy text always looks clearly different from the app's own words and always shows its clause number.
3. **Sources.** Every number on screen carries a source tag: From data, Assumed for this test, or Unknown.
4. **Status.** Outcomes and severities are never shown by colour alone: each has an icon and the word from the UI word table.
5. **AI suggestions.** Anything the AI proposed is visibly marked "Suggested by AI" until a person approves it.
6. **Motion.** Motion only answers an action, such as a Situation Map cell filling or a citizen moving from Blocked to Can claim on retest. No decorative entrance animations. Respect reduced-motion settings.
7. **Empty and error states.** Each tells the officer what to do next in one sentence.
8. **Always visible.** The current policy version and the money spent so far.
9. **The Situation Map** is the most memorable element of the app, on the Test screen; keep everything around it quiet. Its data and behaviour are fixed in Task 16. Its look is open.

---

## Section 3: File Structure

```
civic-zero/
├── package.json                    workspaces, root scripts: dev, test, lint, datapack
├── tsconfig.base.json              strict settings shared by all packages
├── eslint.config.js                layer boundaries for api and web
├── .gitignore
├── .env.example                    AWS_PROFILE, AWS_REGION, ports
├── README.md
├── docs/plans/                     this plan
├── scripts/
│   └── buildDataPack.ts            fetches DOSM tables, writes apps/api/data/datapack-my.json
├── packages/core/                  @civic/core, pure logic, no I/O
│   └── src/
│       ├── index.ts                public door
│       ├── types/
│       │   ├── result.ts           Result<T>
│       │   ├── policy.ts           Clause, PolicyRule, ClauseReading, Question, PolicyModel + zod
│       │   ├── citizen.ts          FactKey, Fact, Citizen + zod
│       │   ├── journey.ts          Outcome, Journey, JourneyStep
│       │   ├── issue.ts            Issue, Severity, IssueStatus
│       │   ├── coverage.ts         Factor, Situation, CoverageReport
│       │   ├── retest.ts           ChangeIntent, Transition, RetestResult
│       │   ├── dataPack.ts         StateCode, StateData, DataPack + zod
│       │   └── project.ts          Project, PolicyVersion, Run, AiCall, Population
│       └── utils/
│           ├── clauseSplitter.ts   splitClauses
│           ├── readingCheck.ts     checkReading, verifyQuote
│           ├── rulesEngine.ts      evaluateEligibility, findRoute
│           ├── journeyRunner.ts    runJourney
│           ├── pairwise.ts         generatePairwise
│           ├── coverage.ts         buildFactorCatalogue, listSituations, levelOf, measureCoverage
│           ├── citizenFactory.ts   casesToCitizens, describeCitizen
│           ├── issueGrouping.ts    groupIssues, severityFor
│           ├── retestCompare.ts    compareVersions
│           ├── impactEstimate.ts   estimateShareBelow
│           ├── csvCitizens.ts      guessMapping, normaliseValue, rowsToCitizens
│           └── malaysianNames.ts   pickName
│       (each file has a sibling *.test.ts)
├── apps/api/                       Hono server
│   ├── data/datapack-my.json       generated
│   ├── fixtures/skas-2026/         policy.pdf, project.json with stored AI outputs
│   ├── .data/projects/             runtime project files, gitignored
│   └── src/
│       ├── main.ts                 starts @hono/node-server on API_PORT
│       ├── app.ts                  builds the Hono app, mounts feature routers
│       ├── config/env.ts           the only reader of process.env
│       ├── utils/errorParser.ts    parseError
│       ├── services/
│       │   ├── bedrockService.ts   callForJson, AiCallError kinds
│       │   ├── pdfService.ts       extractPdfText
│       │   ├── projectStore.ts     listProjects, loadProject, saveProject, createProject
│       │   ├── jobService.ts       startJob, subscribe, getJob
│       │   ├── dataPackService.ts  loadDataPack
│       │   └── ai/
│       │       ├── policyReader.ts     readClauses, applyAnswers, rereadClauses
│       │       ├── testArchitect.ts    proposeEdgeCases
│       │       ├── citizenReasoner.ts  judgeUnknown
│       │       ├── fixProposer.ts      proposeFix
│       │       ├── issueExplainer.ts   answerAboutIssue
│       │       └── reportWriter.ts     writeReport
│       └── features/
│           ├── projects/   index.ts, projectRoutes.ts, exampleSeed.ts
│           ├── policy/     index.ts, policyRoutes.ts, readingWorkflow.ts
│           ├── population/ index.ts, populationRoutes.ts
│           ├── testRuns/   index.ts, testRunRoutes.ts, testRunLoop.ts
│           ├── issues/     index.ts, issueRoutes.ts
│           ├── revisions/  index.ts, revisionRoutes.ts, revisionWorkflow.ts
│           ├── reports/    index.ts, reportRoutes.ts
│           └── jobs/       index.ts, jobRoutes.ts
└── apps/web/                       React + Vite
    └── src/
        ├── main.tsx, App.tsx
        ├── config/env.ts           VITE_API_URL
        ├── constants/theme.ts      design tokens from the approved design direction
        ├── constants/copy.ts       the UI word table
        ├── services/               apiClient.ts and one *Api.ts per backend feature
        ├── hooks/                  useProject.ts, useJobEvents.ts, useIssues.ts
        ├── components/             AppShell, StepNav, OutcomeTag, SeverityBadge, FactTag,
        │                           ClauseQuote, CitizenCard, SituationMap, AiSuggestion, EmptyState
        ├── navigation/routes.tsx
        └── features/
            ├── home/        HomeScreen, UploadDropzone
            ├── prepare/     PrepareScreen, ReadingCheckBar, ClauseRow, QuestionCard
            ├── population/  PopulationScreen, PlacePicker, EvidencePanel, CsvMapping
            ├── testRun/     TestRunScreen, ActivityFeed, RunCounters
            ├── issues/      IssuesScreen, IssueRow, IssueDetail, AskAboutIssue
            ├── revisions/   RefineScreen, ClauseEditor, IntentPicker, RetestScreen, TransitionTable
            └── report/      ReportScreen, print.css
```

---

## Section 4: Tasks

### Task 1: Scaffold the monorepo

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `.gitignore`, `.env.example`, `eslint.config.js`, `README.md`
- Create: `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/src/index.ts`, `packages/core/src/types/result.ts`, `packages/core/src/types/result.test.ts`
- Create: `apps/api/package.json`, `apps/api/tsconfig.json`
- Create: `apps/web/` via `npm create vite@latest web -- --template react-ts` inside `apps/`

**Interfaces:**
- Produces: `type Result<T> = { ok: true; data: T } | { ok: false; error: string; kind?: string }`, exported from `@civic/core`.
- Produces: root scripts `npm run dev` runs api and web together; `npm test` runs Vitest in every workspace; `npm run lint` runs ESLint.

- [ ] **Step 1:** `git init`. Write `.gitignore` with Law 15 entries plus `node_modules`, `dist`, `apps/api/.data`, `.env`. Commit "chore: empty repo with gitignore".
- [ ] **Step 2:** Create root `package.json` with `"workspaces": ["packages/*", "apps/*"]`, `"type": "module"`, scripts: `dev` = `concurrently -n api,web "npm -w apps/api run dev" "npm -w apps/web run dev"`, `test` = `npm -ws run test --if-present`, `lint` = `eslint .`, `datapack` = `tsx scripts/buildDataPack.ts`. Dev deps: `typescript`, `vitest`, `tsx`, `concurrently`, `eslint`, `typescript-eslint`, `eslint-plugin-import`, `eslint-import-resolver-typescript`.
- [ ] **Step 3:** `tsconfig.base.json`: `strict: true`, `noUncheckedIndexedAccess: true`, `module: "NodeNext"` for core and api, `target: "ES2022"`. Core package name `@civic/core`, `main` and `types` point at `src/index.ts`, consumed as TypeScript source through workspaces.
- [ ] **Step 4:** Scaffold web with the Vite React TS template, then add Tailwind 4 with `@tailwindcss/vite`, then `npx shadcn@latest init`. Add the path aliases from the coding-structure TypeScript reference to `apps/web/tsconfig.app.json` and set `resolve: { tsconfigPaths: true }` in `vite.config.ts`.
- [ ] **Step 5: Write the failing test** `packages/core/src/types/result.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { ok, fail } from './result';

describe('Result helpers', () => {
  it('wraps data', () => expect(ok(3)).toEqual({ ok: true, data: 3 }));
  it('wraps an error with an optional kind', () =>
    expect(fail('Sign-in expired', 'auth_expired')).toEqual({ ok: false, error: 'Sign-in expired', kind: 'auth_expired' }));
});
```

- [ ] **Step 6:** Run `npm -w packages/core run test`. Expected: FAIL, `ok` is not exported.
- [ ] **Step 7:** Implement `ok<T>(data: T): Result<T>` and `fail(error: string, kind?: string): Result<never>` in `packages/core/src/types/result.ts`.
- [ ] **Step 8:** Run the test. Expected: PASS.
- [ ] **Step 9:** Write `eslint.config.js` with `import/no-restricted-paths` zones for `apps/api/src` and `apps/web/src` per the coding-structure TypeScript reference. One zone per feature folder blocks sibling feature imports. Prove it is live: add `import '../issues'` inside `apps/api/src/features/policy/index.ts`, run `npm run lint`, see it fail, remove it.
- [ ] **Step 10:** Commit "chore: scaffold workspaces, core Result, lint boundaries".

---

### Task 2: Core domain types and schemas

**Files:**
- Create: `packages/core/src/types/policy.ts`, `citizen.ts`, `journey.ts`, `issue.ts`, `coverage.ts`, `retest.ts`, `dataPack.ts`, `project.ts`
- Test: `packages/core/src/types/policy.test.ts`

**Interfaces:**
- Produces the types and Zod schemas below. Zod schemas end in `Schema`. Types are `z.infer` of them where a schema exists. Later tasks use these names exactly.

```ts
// policy.ts
export type ClauseId = string;                       // "1", "2.1", "P3"
export interface Clause { id: ClauseId; text: string; page: number; heading?: string }

export type Channel = 'app' | 'counter' | 'phone' | 'agent';
export type NumField = 'householdIncome' | 'age' | 'eligibleChildren';
export type Condition =
  | { field: NumField; op: '<' | '<=' | '>' | '>=' | '=='; value: number }
  | { field: 'householdType'; op: 'in'; values: HouseholdType[] };

interface RuleBase { id: string; clauseId: ClauseId; quote: string; source: 'document' | 'officer' }
export type PolicyRule =
  | (RuleBase & { kind: 'eligibility'; category: string; conditions: Condition[] })
  | (RuleBase & { kind: 'list_required'; appealAvailable: boolean | 'unknown' })
  | (RuleBase & { kind: 'step'; stepName: string; order: number; channels: Channel[]; proxyAllowed: boolean | 'unknown' })
  | (RuleBase & { kind: 'deadline'; stepName: string; lateOutcome: 'excluded' | 'unknown' });

export type ClauseStatus = 'rule' | 'no_rule' | 'unclear';
export interface ClauseReading {
  clauseId: ClauseId; status: ClauseStatus;
  plainSummary: string;                              // one sentence, plain English
  quotes: string[];                                  // exact words relied on
  ruleIds: string[];
}
export interface Question {
  id: string; clauseId: ClauseId; text: string;
  proposedReading?: string;                          // what Confirm would accept
  answer?: { kind: 'confirm' | 'clarify' | 'not_sure'; text?: string };
}
export interface PolicyModel {
  family: 'household_cash_aid';
  clauses: Clause[]; readings: ClauseReading[]; rules: PolicyRule[]; questions: Question[];
}
export const PolicyRuleSchema: z.ZodType<PolicyRule>;      // discriminated on kind
export const ClauseReadingSchema: z.ZodType<ClauseReading>;
export const ReadingChunkSchema: z.ZodObject;              // { readings, rules, questions }, the AI output shape
export type ReadingChunk = z.infer<typeof ReadingChunkSchema>;

// citizen.ts
export type StateCode = 'JHR'|'KDH'|'KTN'|'MLK'|'NSN'|'PHG'|'PRK'|'PLS'|'PNG'|'SGR'|'TRG'|'KUL'|'PJY'|'SBH'|'SWK'|'LBN';
export type HouseholdType = 'married' | 'single_parent' | 'widowed' | 'divorced' | 'single';
export type FactKey = 'state' | 'householdIncome' | 'age' | 'householdType' | 'eligibleChildren'
  | 'onRecipientList' | 'appAccess' | 'counterReachable' | 'hasHelper' | 'actsOnDay';
export type FactValue = string | number | boolean;
export interface Fact { key: FactKey; value: FactValue | 'unknown'; source: 'data' | 'assumed' | 'unknown'; note?: string; evidenceRef?: string }
// appAccess: 'usable' | 'not_usable'; counterReachable, hasHelper, onRecipientList: boolean; actsOnDay: 'in_window' | 'after_deadline'
export interface Citizen {
  id: string;                                        // "CZ-SWK-0042"
  name: string; story: string;                       // human face, never used by the engine
  facts: Fact[]; origin: 'pairwise' | 'architect' | 'private_row';
  round: number; createdInVersion: number;
}
export const CitizenProposalSchema: z.ZodObject;           // AI output: name, story, facts without source
export type CitizenProposal = z.infer<typeof CitizenProposalSchema>;

// journey.ts
export type Outcome = 'route_open' | 'blocked' | 'excluded' | 'unknown';
export interface JourneyStep { label: string; clauseId?: ClauseId; ruleId?: string; result: 'pass' | 'fail' | 'unknown' | 'info'; detail: string }
export interface Journey {
  citizenId: string; version: number; outcome: Outcome; steps: JourneyStep[];
  blockedBy?: { ruleId: string; clauseId: ClauseId; requirement: string };
  unknownCause?: { kind: 'citizen_fact' | 'policy_unclear'; factKey?: FactKey; ruleId?: string; clauseId?: ClauseId };
  routeVia?: Channel;
}

// issue.ts
export type Severity = 'critical' | 'medium' | 'low';
export type IssueKind = 'no_route' | 'unclear_rule' | 'wording';
export type IssueStatus = 'open' | 'fixed' | 'reopened' | 'new';
export interface Issue {
  id: string;                                        // "CZ-001", stable per project
  key: string;                                       // `${clauseId}:${requirement}`
  kind: IssueKind; severity: Severity; type: 'confirmed' | 'judgement';
  title: string; clauseId: ClauseId; witnessIds: string[];
  firstSeenVersion: number; status: IssueStatus; history: { version: number; status: IssueStatus }[];
  aiNote?: string;                                   // only for type 'judgement'
}

// coverage.ts
export type FactorKey = 'incomeBand' | 'ageBand' | 'appAccess' | 'counterReachable' | 'hasHelper' | 'onRecipientList' | 'actsOnDay' | 'state';
export interface Factor { key: FactorKey; levels: string[]; measurable: Record<string, boolean> }
export interface Situation { a: { factor: FactorKey; level: string }; b: { factor: FactorKey; level: string } }
export interface CoverageReport { total: number; covered: number; noData: number; uncovered: Situation[] }

// retest.ts
export type ChangeIntent = 'add_route' | 'change_eligibility' | 'clarify_wording';
export type TransitionKind = 'fixed' | 'still_broken' | 'side_effect' | 'intended_change' | 'still_works' | 'unchanged_other';
export interface Transition { citizenId: string; before: Outcome; after: Outcome; kind: TransitionKind; issueKeyBefore?: string; issueKeyAfter?: string }
export interface RetestResult { fromVersion: number; toVersion: number; transitions: Transition[]; newIssueKeys: string[]; counts: Record<TransitionKind, number> }

// dataPack.ts
export interface PercentileBin { p: number; min: number; max: number }
export interface StateData {
  code: StateCode; name: string; region: 'west' | 'east';
  incomeYear: number; incomePercentiles: PercentileBin[];
  households?: { year: number; count: number };
  internetAccessPct?: { year: number; value: number };
  sources: string[];
}
export interface DataPack { builtAt: string; national: StateData; states: StateData[] }

// project.ts
export interface PolicyVersion { number: number; model: PolicyModel; confirmedAt?: string; intent?: ChangeIntent[]; intentNote?: string; editedClauseIds: ClauseId[] }
export type Population = { mode: 'public'; states: StateCode[] } | { mode: 'private'; fileName: string; rowCount: number; mapping: Record<string, FactKey> };
export interface Run { id: string; version: number; status: 'running' | 'done' | 'incomplete'; rounds: number; journeys: Journey[]; coverage: CoverageReport; stopReason: string; startedAt: string; costUsd: number }
export interface AiCall { id: string; purpose: string; modelId: string; inputTokens: number; outputTokens: number; latencyMs: number; costUsd: number; output: unknown; at: string }
export interface Project {
  id: string; name: string; createdAt: string; isExample: boolean;
  pdfName?: string; versions: PolicyVersion[]; population?: Population;
  suite: Citizen[]; runs: Run[]; issues: Issue[]; retests: RetestResult[];
  aiLog: AiCall[]; approvals: { at: string; what: string }[]; report?: { markdown: string; at: string };
}
```

- [ ] **Step 1: Write the failing test** `policy.test.ts`:

```ts
it('accepts a step rule and rejects an unknown channel', () => {
  const good = { id: 'R10', clauseId: '10', quote: 'must open the S Pay Global app', source: 'document',
                 kind: 'step', stepName: 'acknowledge', order: 1, channels: ['app'], proxyAllowed: false };
  expect(PolicyRuleSchema.safeParse(good).success).toBe(true);
  expect(PolicyRuleSchema.safeParse({ ...good, channels: ['fax'] }).success).toBe(false);
});
it('produces a JSON schema without $ref for the reading chunk', () => {
  const json = JSON.stringify(z.toJSONSchema(ReadingChunkSchema, { target: 'draft-07' }));
  expect(json.includes('$ref')).toBe(false);
});
```

- [ ] **Step 2:** Run it. Expected: FAIL, schemas not defined.
- [ ] **Step 3:** Implement the schemas in the files above. Never `.register()` or `.meta({ id })` a schema, so `z.toJSONSchema` inlines everything, because the Bedrock Converse tool schema doesn't accept `$ref`. Export all types and schemas through `packages/core/src/index.ts` as named re-exports.
- [ ] **Step 4:** Run it. Expected: PASS.
- [ ] **Step 5:** Commit "feat(core): domain types and schemas".

---

### Task 3: Clause splitting and the reading check

**Files:**
- Create: `packages/core/src/utils/clauseSplitter.ts`, `readingCheck.ts`
- Test: `clauseSplitter.test.ts`, `readingCheck.test.ts`

**Interfaces:**
- Produces: `splitClauses(pages: string[]): Clause[]`
- Produces: `verifyQuote(quote: string, source: string): boolean`
- Produces: `checkReading(clauses: Clause[], readings: ClauseReading[]): { missing: ClauseId[]; unknownIds: ClauseId[]; badQuotes: { clauseId: ClauseId; quote: string }[]; isComplete: boolean }`

- [ ] **Step 1: Write the failing tests:**

```ts
it('splits numbered clauses and keeps page numbers', () => {
  const pages = ['SKAS 2026\n1. Purpose of aid\nHelps households.\n2. Category 1 household', 'income RM5,000 or below.\n2.1 Children must be unmarried.\n(a) aged 18 or below'];
  const c = splitClauses(pages);
  expect(c.map(x => x.id)).toEqual(['1', '2', '2.1']);
  expect(c[1].text).toContain('income RM5,000 or below.');
  expect(c[1].page).toBe(1);
  expect(c[2].text).toContain('(a) aged 18 or below');
});
it('reads Malay clause words', () => {
  expect(splitClauses(['Fasal 3 Syarat kelayakan\nPendapatan isi rumah']).map(c => c.id)).toEqual(['3']);
});
it('falls back to paragraphs when nothing is numbered', () => {
  expect(splitClauses(['First para.\n\nSecond para.']).map(c => c.id)).toEqual(['P1', 'P2']);
});
it('matches quotes ignoring whitespace and case', () => {
  expect(verifyQuote('RM5,000  or BELOW', 'income RM5,000 or below.')).toBe(true);
  expect(verifyQuote('RM6,000 or below', 'income RM5,000 or below.')).toBe(false);
});
it('reports missing, unknown and misquoted clauses', () => {
  const clauses = [{ id: '1', text: 'Helps households.', page: 1 }, { id: '2', text: 'income RM5,000 or below.', page: 1 }];
  const readings = [{ clauseId: '1', status: 'no_rule', plainSummary: 'x', quotes: ['Helps households'], ruleIds: [] },
                    { clauseId: '9', status: 'rule', plainSummary: 'x', quotes: ['made up'], ruleIds: [] }];
  expect(checkReading(clauses, readings)).toEqual({ missing: ['2'], unknownIds: ['9'], badQuotes: [], isComplete: false });
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Clause starts are lines matching `^\s*(\d+(?:\.\d+)*)[.)]?\s+\S` or `^\s*(?:Fasal|Perkara|Clause|Section)\s+(\d+(?:\.\d+)*)\b`, case-insensitive. Lines like `(a)` or `(i)` stay inside the current clause. Text before the first clause becomes `heading` of clause 1. `page` is the 1-based page where the clause starts. `verifyQuote` lowercases and collapses whitespace on both sides, then checks `includes`. Quotes for unknown IDs aren't checked.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(core): clause splitter and reading check".

---

### Task 4: Rules engine and journey runner

**Files:**
- Create: `packages/core/src/utils/rulesEngine.ts`, `journeyRunner.ts`, `packages/core/src/utils/testFixtures.ts`
- Test: `journeyRunner.test.ts`

**Interfaces:**
- Consumes: `PolicyModel`, `Citizen`, `Journey` from Task 2.
- Produces: `evaluateEligibility(rules: PolicyRule[], citizen: Citizen): { result: 'pass' | 'fail' | 'unknown'; failed?: { ruleId: string; clauseId: ClauseId }; unknownFact?: FactKey }`
- Produces: `findRoute(step: Extract<PolicyRule, { kind: 'step' }>, citizen: Citizen): { result: 'pass' | 'fail' | 'unknown'; via?: Channel; unknownCause?: Journey['unknownCause'] }`
- Produces: `runJourney(model: PolicyModel, version: number, citizen: Citizen): Journey`
- Produces: `fixtureModel(channels: Channel[]): PolicyModel` and `fixtureCitizens(): Citizen[]` in `testFixtures.ts`, the Appendix A fixture, reused by Tasks 5, 6, 13 and the web tests in Task 21. Export both through `packages/core/src/index.ts`.

Order inside `runJourney`:
1. Eligibility. Categories are OR; conditions inside a category are AND. If no category passes and none is unknown, the outcome is `excluded`.
2. The `list_required` rule. Not on the list and `appealAvailable` is `false` means `blocked` with requirement `on_recipient_list`. Not on the list and `'unknown'` means `unknown` with cause `policy_unclear`.
3. Each `step` rule by `order`. A channel is usable as follows:
   - `app` when `appAccess` is `'usable'`.
   - `counter` when `counterReachable` is `true`.
   - `agent` when `proxyAllowed` is `true` and `hasHelper` is `true`.
   - `phone` always.

   No usable channel means `blocked` with requirement `step:${stepName}:channel`. If a usable channel can't be ruled out because a fact is `'unknown'`, the outcome is `unknown` with cause `citizen_fact`. If `proxyAllowed` is `'unknown'`, the citizen has a helper and no other channel works, the outcome is `unknown` with cause `policy_unclear`.
4. The `deadline` rule. `actsOnDay` of `'after_deadline'` with `lateOutcome` of `'excluded'` gives `excluded`; with `'unknown'` it gives `unknown` with cause `policy_unclear`.
5. Otherwise `route_open`, with `routeVia` set to the first usable channel in the order the clause lists them.

Every check appends a `JourneyStep` whose `detail` is a plain sentence, for example "Household income RM3,900 is under the RM4,670 limit in clause 4".

- [ ] **Step 1: Write the failing tests** using the master plan's Appendix A fixture. The income rule is `householdIncome < 4670`. `proxyAllowed` is `false`. Citizen H7 is added to plant the side effect:

```ts
const cases = { // income, appAccess, counterReachable
  H1: [4669, 'usable', true], H2: [3900, 'not_usable', true], H3: [3100, 'not_usable', false],
  H4: [4200, 'unknown', false], H5: [4670, 'usable', true], H6: [4671, 'not_usable', true],
  H7: [4000, 'usable', false],
};
it.each([
  ['H1', 'route_open', 'route_open', 'route_open'],
  ['H2', 'blocked',    'route_open', 'route_open'],
  ['H3', 'blocked',    'blocked',    'blocked'],
  ['H4', 'unknown',    'unknown',    'blocked'],
  ['H5', 'excluded',   'excluded',   'excluded'],
  ['H6', 'excluded',   'excluded',   'excluded'],
  ['H7', 'route_open', 'route_open', 'blocked'],
])('%s: V1 app only, V2 app or counter, V3 counter only', (id, v1, v2, v3) => {
  const c = fixtureCitizens().find(x => x.id === id)!;
  expect(runJourney(fixtureModel(['app']), 1, c).outcome).toBe(v1);
  expect(runJourney(fixtureModel(['app', 'counter']), 2, c).outcome).toBe(v2);
  expect(runJourney(fixtureModel(['counter']), 3, c).outcome).toBe(v3);
});
it('names the blocking clause and requirement', () => {
  const j = runJourney(fixtureModel(['app']), 1, fixtureCitizens().find(x => x.id === 'H2')!);
  expect(j.blockedBy).toEqual({ ruleId: 'R10', clauseId: '10', requirement: 'step:acknowledge:channel' });
});
it('marks an unclear proxy rule as policy_unclear', () => {
  const m = fixtureModel(['app']); (m.rules.find(r => r.kind === 'step') as any).proxyAllowed = 'unknown';
  const helped = { ...fixtureCitizens().find(x => x.id === 'H3')!, id: 'H3b' };
  helped.facts = helped.facts.map(f => f.key === 'hasHelper' ? { ...f, value: true } : f);
  expect(runJourney(m, 1, helped).unknownCause?.kind).toBe('policy_unclear');
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `testFixtures.ts`: rule `R4` eligibility on clause `4`, rule `R10` step `acknowledge` on clause `10`. All facts in the fixtures have source `assumed`, `hasHelper` is `false`, `onRecipientList` is `true` and `actsOnDay` is `'in_window'`. Names, used by UI tests: H1 Faridah, H2 Bob, H3 Kong Ah Seng, H4 Mary anak Jalong, H5 Ravi, H6 Nurul, H7 Siti. Then implement `rulesEngine.ts` and `journeyRunner.ts` to the order above.
- [ ] **Step 4:** Run. Expected: PASS, all 7 rows plus 2 tests.
- [ ] **Step 5:** Commit "feat(core): rules engine and journey runner with Appendix A fixture".

---

### Task 5: Coverage and pairwise generation

**Files:**
- Create: `packages/core/src/utils/pairwise.ts`, `coverage.ts`, `citizenFactory.ts`, `malaysianNames.ts`
- Test: `pairwise.test.ts`, `coverage.test.ts`, `citizenFactory.test.ts`

**Interfaces:**
- Produces: `generatePairwise(factors: { key: FactorKey; levels: string[] }[]): Record<FactorKey, string>[]`
- Produces: `buildFactorCatalogue(model: PolicyModel, states: StateCode[]): Factor[]`
- Produces: `levelOf(factor: FactorKey, model: PolicyModel, citizen: Citizen): string | null`
- Produces: `listSituations(factors: Factor[]): Situation[]`
- Produces: `measureCoverage(factors: Factor[], model: PolicyModel, citizens: Citizen[]): CoverageReport`
- Produces: `casesToCitizens(cases: Record<FactorKey, string>[], model: PolicyModel, opts: { round: number; version: number; idPrefix: string }): Citizen[]`
- Produces: `describeCitizen(citizen: Citizen): string[]`, the code-generated labels such as "Can't use the app" and "Can't reach a counter".
- Produces: `pickName(seed: number): { name: string; gender: 'f' | 'm' }`, from a fixed list of 40 Malaysian names across communities.

Pairwise is written by hand: `covertable` was last pushed in August 2024, more than 6 months ago, and `pict-node` needs the native PICT binary, which is a risk on Windows. A greedy all-pairs generator is short and fully tested here. Algorithm:

```
uncovered = every pair of levels across two different factors
while uncovered is not empty:
  start a row with the first uncovered pair
  for each remaining factor in fixed key order:
    pick the level that covers the most still-uncovered pairs with the levels already in the row;
    break ties by the level's position in the list
  remove every pair the row covers; append the row
```

The catalogue rules:
- **`incomeBand`:** levels `below`, `at`, `above`, built from the first numeric `householdIncome` condition. "At" means exactly the limit for `<=`, and the limit for `<`, which fails.
- **`ageBand`:** the same, only if an age condition exists.
- **`appAccess`:** `usable`, `not_usable`, `unknown`, if any step allows `app`.
- **`counterReachable`:** `true`, `false`, always.
- **`hasHelper`:** `true`, `false`, if any step's `proxyAllowed` is not `false`.
- **`onRecipientList`:** `true`, `false`, if a `list_required` rule exists.
- **`actsOnDay`:** `in_window`, `after_deadline`, if a `deadline` rule exists.
- **`state`:** only when two or more states are selected.

A level is not measurable only for `appAccess=unknown`.

`casesToCitizens` turns income levels into amounts: `below` = limit − 770 rounded to tens, `at` = the limit, `above` = limit + 1. Every fact it sets has source `assumed`, except `state`, which has source `data` when the state is one the officer picked.

- [ ] **Step 1: Write the failing tests:**

```ts
it('covers every pair and is deterministic', () => {
  const f = [{ key: 'incomeBand', levels: ['below', 'at', 'above'] }, { key: 'appAccess', levels: ['usable', 'not_usable'] }, { key: 'counterReachable', levels: ['true', 'false'] }] as const;
  const rows = generatePairwise([...f]);
  expect(rows.length).toBeLessThanOrEqual(9);
  for (const [i, a] of f.entries()) for (const b of f.slice(i + 1)) for (const la of a.levels) for (const lb of b.levels)
    expect(rows.some(r => r[a.key] === la && r[b.key] === lb)).toBe(true);
  expect(generatePairwise([...f])).toEqual(rows);
});
it('counts situations as level pairs', () => {
  const cat = buildFactorCatalogue(fixtureModel(['app']), ['SWK']);
  expect(cat.map(f => f.key)).toEqual(['incomeBand', 'appAccess', 'counterReachable']);
  expect(listSituations(cat)).toHaveLength(3 * 3 + 3 * 2 + 3 * 2);
});
it('reports coverage from the Appendix A citizens', () => {
  const r = measureCoverage(buildFactorCatalogue(fixtureModel(['app']), ['SWK']), fixtureModel(['app']), fixtureCitizens());
  expect(r.total).toBe(21);
  expect(r.noData).toBe(5);            // the 5 pairs that include appAccess=unknown
  expect(r.covered + r.uncovered.length + r.noData).toBe(21);
});
it('turns cases into labelled citizens', () => {
  const [c] = casesToCitizens([{ incomeBand: 'at', appAccess: 'not_usable', counterReachable: 'false' } as any], fixtureModel(['app']), { round: 1, version: 1, idPrefix: 'CZ-SWK' });
  expect(c.facts.find(f => f.key === 'householdIncome')?.value).toBe(4670);
  expect(describeCitizen(c)).toEqual(expect.arrayContaining(["Can't use the app", "Can't reach a counter"]));
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement the four files.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(core): coverage catalogue, pairwise generator, citizen factory".

---

### Task 6: Issue grouping, severity and retest comparison

**Files:**
- Create: `packages/core/src/utils/issueGrouping.ts`, `retestCompare.ts`
- Test: `issueGrouping.test.ts`, `retestCompare.test.ts`

**Interfaces:**
- Produces: `severityFor(kind: IssueKind): Severity`, mapping `no_route` → `critical`, `unclear_rule` → `medium`, `wording` → `low`.
- Produces: `groupIssues(input: { journeys: Journey[]; model: PolicyModel; version: number; previous: Issue[] }): Issue[]`
  - Each `blocked` journey adds a witness to issue key `${blockedBy.clauseId}:${blockedBy.requirement}` with kind `no_route`, type `confirmed`.
  - Each `unknown` journey with cause `policy_unclear` adds a witness to key `${clauseId}:unclear:${ruleId}` with kind `unclear_rule`.
  - Each reading with status `unclear` whose question was answered `not_sure`, and which no issue already covers, becomes key `${clauseId}:wording` with kind `wording`.
  - Keys found in `previous` keep their `id`. New keys get the next `CZ-00n`.
  - A previous issue whose key now has zero witnesses keeps its `id` with status unchanged. Only `compareVersions` and the officer's approval may set `fixed`.
  - `title` is a code template, for example "No way to complete acknowledge without the app" for `step:acknowledge:channel` when the only channel is `app`.
- Produces: `compareVersions(input: { before: Journey[]; after: Journey[]; intents: ChangeIntent[] }): RetestResult`
  - Blocked to `route_open`: `fixed`.
  - Blocked to blocked: `still_broken`.
  - `route_open` to `route_open`: `still_works`.
  - `route_open` to blocked or `excluded`: `side_effect`, except `route_open` to `excluded` when the intents include `change_eligibility`, which is `intended_change`.
  - Anything else: `unchanged_other`.
  - `newIssueKeys` lists the blocked keys in `after` that never appear in `before`.

- [ ] **Step 1: Write the failing tests:**

```ts
const run = (ch: Channel[], v: number) => fixtureCitizens().map(c => runJourney(fixtureModel(ch), v, c));
it('groups H2 and H3 into one critical issue', () => {
  const issues = groupIssues({ journeys: run(['app'], 1), model: fixtureModel(['app']), version: 1, previous: [] });
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({ id: 'CZ-001', key: '10:step:acknowledge:channel', severity: 'critical', type: 'confirmed', witnessIds: ['H2', 'H3'], status: 'new' });
});
it('V1 to V2 fixes H2 and keeps H3 broken', () => {
  const r = compareVersions({ before: run(['app'], 1), after: run(['app', 'counter'], 2), intents: ['add_route'] });
  expect(r.transitions.find(t => t.citizenId === 'H2')?.kind).toBe('fixed');
  expect(r.transitions.find(t => t.citizenId === 'H3')?.kind).toBe('still_broken');
  expect(r.counts.side_effect).toBe(0);
});
it('V2 to V3 catches the planted side effect on H7', () => {
  const r = compareVersions({ before: run(['app', 'counter'], 2), after: run(['counter'], 3), intents: ['add_route'] });
  expect(r.transitions.find(t => t.citizenId === 'H7')).toMatchObject({ before: 'route_open', after: 'blocked', kind: 'side_effect' });
  expect(r.counts.side_effect).toBe(1);
});
it('keeps the same issue id across versions', () => {
  const v1 = groupIssues({ journeys: run(['app'], 1), model: fixtureModel(['app']), version: 1, previous: [] });
  const v2 = groupIssues({ journeys: run(['app', 'counter'], 2), model: fixtureModel(['app', 'counter']), version: 2, previous: v1 });
  expect(v2.find(i => i.key === v1[0].key)?.id).toBe('CZ-001');
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement both files.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(core): issue grouping, severity, retest comparison".

---

### Task 7: Impact estimate, CSV citizens and the DOSM data pack

**Files:**
- Create: `packages/core/src/utils/impactEstimate.ts`, `csvCitizens.ts`
- Create: `scripts/buildDataPack.ts`
- Test: `impactEstimate.test.ts`, `csvCitizens.test.ts`

**Interfaces:**
- Produces: `estimateShareBelow(bins: PercentileBin[], limit: number, op: '<' | '<='): { lowerPct: number; upperPct: number }`. Each bin is 1 percentage point. A bin counts fully when its `max` passes the rule. It is excluded when its `min` fails. A bin that straddles the limit adds 1 to `upperPct` only.
- Produces: `estimateHouseholds(state: StateData, share: { lowerPct: number; upperPct: number }): { lower: number; upper: number } | null`
- Produces: `normaliseValue(key: FactKey, raw: string): { ok: true; value: FactValue } | { ok: false; reason: string }`
- Produces: `guessMapping(headers: string[]): Record<string, FactKey>`
- Produces: `rowsToCitizens(rows: string[][], headers: string[], mapping: Record<string, FactKey>): { citizens: Citizen[]; rejected: { row: number; reason: string }[] }`. Mapped facts get source `data`. Unmapped keys get value `'unknown'` with source `unknown`. Row numbers are 1-based, excluding the header.

- [ ] **Step 1: Write the failing tests:**

```ts
it('gives the Appendix A Sarawak and Malaysia bounds', () => {
  const sarawak = Array.from({ length: 100 }, (_, i) =>
    i < 39 ? { p: i + 1, min: i * 100, max: i * 100 + 99 }
    : i === 39 ? { p: 40, min: 3900, max: 4668 }
    : { p: i + 1, min: 4670 + (i - 40) * 100, max: 4670 + (i - 40) * 100 + 99 });
  expect(estimateShareBelow(sarawak, 4670, '<')).toEqual({ lowerPct: 40, upperPct: 40 });
  const national = Array.from({ length: 100 }, (_, i) =>
    i < 28 ? { p: i + 1, min: i * 160, max: i * 160 + 159 }
    : i === 28 ? { p: 29, min: 4633, max: 4738 }
    : { p: i + 1, min: 4739 + (i - 29) * 160, max: 4739 + (i - 29) * 160 + 159 });
  expect(estimateShareBelow(national, 4670, '<')).toEqual({ lowerPct: 28, upperPct: 29 });
});
it.each([
  ['householdIncome', 'RM 4,200', 4200], ['householdIncome', '4200.00', 4200],
  ['appAccess', 'Ya', 'usable'], ['appAccess', 'tidak', 'not_usable'], ['counterReachable', 'yes', true],
])('normalises %s %s', (k, raw, v) => expect(normaliseValue(k as FactKey, raw)).toEqual({ ok: true, value: v }));
it('rejects blank income with a row number, not silently', () => {
  const r = rowsToCitizens([['', 'Ya'], ['3900', 'Tidak']], ['pendapatan', 'boleh_guna_app'], { pendapatan: 'householdIncome', boleh_guna_app: 'appAccess' });
  expect(r.rejected).toEqual([{ row: 1, reason: 'Household income is empty' }]);
  expect(r.citizens).toHaveLength(1);
});
it('guesses Malay and English headers', () => {
  expect(guessMapping(['Pendapatan Isi Rumah', 'Umur', 'State'])).toEqual({ 'Pendapatan Isi Rumah': 'householdIncome', Umur: 'age', State: 'state' });
});
```

Both arrays rise steadily, like real percentiles. In Sarawak, `p` 40 ends at RM4,668 and `p` 41 starts at RM4,670. Nationally, `p` 29 spans RM4,633 to RM4,738. These match the master plan's Appendix A.

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement both files. For a missing household income, `rowsToCitizens` rejects the row with that reason. For other missing facts, it uses `'unknown'`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Write `scripts/buildDataPack.ts`. It fetches `https://api.data.gov.my/data-catalogue?id=<id>` for `hies_state_percentile`, `hies_malaysia_percentile`, `hh_profile_state` and `hh_access_internet`, paging with `limit` and `offset`, with a 15 s timeout per request. For each, it keeps the latest year present. It maps state names to `StateCode`, builds `PercentileBin` from the `minimum` and `maximum` variables, takes internet access where strata is the overall total, validates against the `DataPack` schema and writes `apps/api/data/datapack-my.json`. Each `sources` entry is the OpenDOSM catalogue URL plus the year.
- [ ] **Step 6:** Run `npm run datapack` on the laptop. Expected: the file exists, has 16 states plus `national`, and Sarawak's bounds for `< 4670` print to the console. If the field names differ from `minimum` and `maximum`, print the first row's keys, adjust the mapping, and rerun.
- [ ] **Step 7:** Commit "feat: impact estimate, CSV citizens, DOSM data pack".

---

### Task 8: API foundation: config, store, jobs and Bedrock

**Files:**
- Create: `apps/api/src/config/env.ts`, `utils/errorParser.ts`, `services/projectStore.ts`, `services/jobService.ts`, `services/bedrockService.ts`, `services/dataPackService.ts`, `app.ts`, `main.ts`, `features/jobs/index.ts`, `features/jobs/jobRoutes.ts`
- Create: `apps/api/scripts/smokeBedrock.ts`
- Test: `services/projectStore.test.ts`, `services/jobService.test.ts`, `services/bedrockService.test.ts`, `utils/errorParser.test.ts`

**Interfaces:**
- Produces: `config` with these fields:
  - `apiPort`: default 8787
  - `awsProfile`: default `civic-zero`
  - `awsRegion`: default `ap-southeast-5`
  - `models.reasoning`: `global.anthropic.claude-sonnet-4-6`
  - `models.fast`: `global.anthropic.claude-haiku-4-5-20251001-v1:0`
  - `pricesPerMTok`: `{ reasoning: { in: 3, out: 15 }, fast: { in: 1, out: 5 } }`. These are USD list-price estimates; check the Bedrock pricing page and edit if different.
  - `dataDir`: `apps/api/.data`
  - `runCostCapUsd`: 1.0
  - `aiConcurrency`: 3
- Produces: `parseError(cause: unknown): { message: string; kind: 'auth_expired' | 'throttled' | 'model_denied' | 'timeout' | 'invalid_output' | 'unknown' }`. It logs the raw error once.
- Produces: `listProjects(): Promise<Result<Pick<Project,'id'|'name'|'createdAt'|'isExample'>[]>>`, `loadProject(id: string): Promise<Result<Project>>`, `saveProject(p: Project): Promise<Result<true>>`, `createProject(name: string): Promise<Result<Project>>`. One file per project at `${dataDir}/projects/${id}.json`, written to a temp file and renamed.
- Produces: `startJob(kind: string, projectId: string, work: (emit: (e: JobEvent) => void, signal: AbortSignal) => Promise<void>): string`, `subscribe(jobId: string, listener: (e: JobEvent) => void): () => void`, `getJob(jobId: string): JobState | undefined`, `cancelJob(jobId: string): void`.
  - `type JobEvent = { type: 'progress'; message: string; data?: unknown } | { type: 'done'; data?: unknown } | { type: 'failed'; message: string; kind: string }`
  - Events are kept per job so late subscribers get the full history.
- Produces: `callForJson<T>(req: { purpose: string; tier: 'reasoning' | 'fast'; system: string; prompt: string; schema: z.ZodType<T>; toolName: string; maxTokens: number }): Promise<Result<{ data: T; call: AiCall }>>`
  - It sends Converse with `toolConfig.tools = [{ toolSpec: { name, description, inputSchema: { json: z.toJSONSchema(schema, { target: 'draft-07' }) } } }]` and `toolChoice: { tool: { name } }`.
  - It reads the `toolUse.input` block and validates it with `schema.safeParse`.
  - On a parse failure, it retries once with the Zod error appended to the prompt.
  - The client is built once with `fromIni({ profile: config.awsProfile })`, `region: config.awsRegion`, `maxAttempts: 4` and a 90 s request timeout.
  - `stopReason` `max_tokens` returns `fail('The AI answer was cut off', 'invalid_output')`.
- Produces: `GET /api/jobs/:id/events` streams job events as SSE with `streamSSE`; `POST /api/jobs/:id/cancel`.
- Produces: `loadDataPack(): Promise<Result<DataPack>>` and `GET /api/datapack`.

- [ ] **Step 1: Write the failing tests:**

```ts
// errorParser.test.ts
it.each([
  [{ name: 'ExpiredTokenException' }, 'auth_expired'], [{ name: 'UnrecognizedClientException' }, 'auth_expired'],
  [{ name: 'ThrottlingException' }, 'throttled'], [{ name: 'AccessDeniedException' }, 'model_denied'],
  [{ name: 'TimeoutError' }, 'timeout'], [new Error('boom'), 'unknown'],
])('classifies %o', (err, kind) => expect(parseError(err).kind).toBe(kind));
it('tells the officer how to sign in again', () =>
  expect(parseError({ name: 'ExpiredTokenException' }).message).toBe('Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.'));
// projectStore.test.ts, with dataDir set to a temp folder
it('round-trips a project', async () => { /* createProject → saveProject → loadProject equals */ });
it('returns a not-found error for a missing id', async () =>
  expect(await loadProject('nope')).toEqual({ ok: false, error: 'This project no longer exists.', kind: 'not_found' }));
// jobService.test.ts
it('replays past events to a late subscriber', async () => { /* start job emitting 2 progress + done; subscribe after; receives 3 */ });
// bedrockService.test.ts, with the Bedrock client mocked through an injected send function
it('retries once when the tool output fails validation', async () => { /* first send returns bad input, second good; expect ok and send called twice */ });
it('returns invalid_output when stopReason is max_tokens', async () => { /* expect kind 'invalid_output' */ });
it('returns auth_expired when the token has expired', async () => { /* send rejects ExpiredTokenException; expect kind 'auth_expired' */ });
```

- [ ] **Step 2:** Run `npm -w apps/api run test`. Expected: FAIL.
- [ ] **Step 3:** Implement. `bedrockService.ts` exports `setSendForTests(fn)` so tests swap the network call. Cost = `in / 1e6 × price.in + out / 1e6 × price.out`.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Write `scripts/smokeBedrock.ts`. It asks each tier for `{ greeting: string }` and prints model, tokens, latency and cost. Run `npx tsx apps/api/scripts/smokeBedrock.ts`. Expected: two lines of output. If the reasoning tier returns `model_denied`, set `models.reasoning` to the fast model ID and note it in the README.
- [ ] **Step 6:** `app.ts` mounts `/api/jobs` and `/api/datapack`, plus CORS for `http://localhost:5173`. `main.ts` serves it. `npm -w apps/api run dev` uses `tsx watch src/main.ts`. Check `curl http://localhost:8787/api/datapack` returns JSON.
- [ ] **Step 7:** Commit "feat(api): config, store, jobs with SSE, Bedrock JSON calls".

---

### Task 9: Policy reading and questions

**Files:**
- Create: `apps/api/src/services/pdfService.ts`, `services/ai/policyReader.ts`, `features/projects/index.ts`, `features/projects/projectRoutes.ts`, `features/policy/index.ts`, `features/policy/policyRoutes.ts`, `features/policy/readingWorkflow.ts`
- Test: `services/pdfService.test.ts`, `features/policy/readingWorkflow.test.ts`
- Fixtures, already provided: `apps/api/fixtures/scanned.pdf` and `apps/api/fixtures/skas-2026/policy.pdf`

**Interfaces:**
- Consumes: `splitClauses`, `checkReading` (Task 3); `callForJson`, `startJob`, `saveProject` (Task 8).
- Produces: `extractPdfText(bytes: Uint8Array): Promise<Result<{ pages: string[] }>>`. If fewer than 40 non-space characters are found, it returns `fail('This PDF looks like a scan. Please upload a PDF with selectable text.', 'scanned_pdf')`.
- Produces: `readClauses(chunk: Clause[], context: { title: string; definitions: Clause[] }): Promise<Result<{ data: ReadingChunk; call: AiCall }>>`. Tier `reasoning`, `maxTokens` 6000. The system prompt fixes the rule format, says the model must answer every clause ID in the chunk, must copy quotes exactly, must not invent clause numbers, and must ask a question instead of guessing.
- Produces: `applyAnswers(model: PolicyModel, answered: Question[]): Promise<Result<{ data: { rules: PolicyRule[]; readings: ClauseReading[] }; call: AiCall }>>`. It only returns rules and readings for the clauses the answers touch. Rules changed by a `clarify` answer get `source: 'officer'`. A `not_sure` answer leaves any related field `'unknown'`.
- Produces: `runReading(project: Project, pages: string[], emit): Promise<Result<PolicyModel>>`. It splits, then reads chunks of 12 at concurrency 3, then runs `checkReading`, then re-asks once for `missing`, dropping unknown IDs and bad quotes. Clauses still missing get a reading with status `unclear`, `plainSummary` "Couldn't read this clause. Check it yourself." and a question.
- Routes:
  - `POST /api/projects` with `{ name }`
  - `GET /api/projects`
  - `GET /api/projects/:id`
  - `POST /api/projects/:id/policy`: multipart `file`, returns `{ jobId }`
  - `PATCH /api/projects/:id/questions/:qid`: body `{ kind, text? }`
  - `POST /api/projects/:id/policy/confirm`: runs `applyAnswers` if any answer is `clarify`, then sets `confirmedAt`, records an approval, and returns `409` with `{ error: 'Answer every question first.' }` while any question has no answer.

- [ ] **Step 1: Write the failing tests:**

```ts
it('refuses a scanned PDF before any AI call', async () => {
  const r = await extractPdfText(await readFile('fixtures/scanned.pdf'));
  expect(r).toMatchObject({ ok: false, kind: 'scanned_pdf' });
});
it('re-asks once for a missing clause and then marks it unclear', async () => {
  // readClauses mocked: first answer omits clause "7" both times
  const r = await runReading(project, pages, () => {});
  const seven = r.ok && r.data.readings.find(x => x.clauseId === '7');
  expect(seven).toMatchObject({ status: 'unclear', plainSummary: "Couldn't read this clause. Check it yourself." });
  expect(mockReadClauses).toHaveBeenCalledTimes(2);
});
it('drops a rule whose quote is not in the document', async () => { /* mocked output with fake quote → rule absent, clause marked unclear */ });
it('blocks confirm while a question is unanswered', async () => { /* PATCH none; POST confirm → 409 */ });
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Both fixture PDFs already exist. Expect `splitClauses` on `policy.pdf` to give clause IDs `1` to `13`, with clauses 8 to 13 on page 2.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Live check.** Upload `skas-2026/policy.pdf` through `curl -F file=@... /api/projects/<id>/policy`, then follow `/api/jobs/<jobId>/events`. Expected: 13 of 13 clauses read, at least one question, and an `aiLog` entry with cost.
- [ ] **Step 6:** Commit "feat(api): PDF reading with completeness checks and questions".

---

### Task 10: Population

**Files:**
- Create: `apps/api/src/features/population/index.ts`, `populationRoutes.ts`
- Test: `features/population/populationRoutes.test.ts`

**Interfaces:**
- Consumes: `loadDataPack`, `estimateShareBelow`, `estimateHouseholds`, `guessMapping`, `rowsToCitizens`.
- Routes:
  - `PUT /api/projects/:id/population/public` with `{ states: StateCode[] }`. At least 1 state is required. Returns per-state evidence: `{ code, name, households, shareBelow: { lowerPct, upperPct }, internetAccessPct, sources, unknowns: string[] }`. `unknowns` always includes "How many of these households can use the app" and "How far people live from a counter".
  - `POST /api/projects/:id/population/csv`: multipart CSV, at most 5 MB and 20,000 rows. Returns `{ headers, guessedMapping, preview: first 5 rows }` and keeps the parsed rows on disk next to the project.
  - `PUT /api/projects/:id/population/private` with `{ mapping }`. Returns `{ rowCount, accepted, rejected: { row, reason }[], missingByColumn }` and saves `population`.
- CSV parsing uses `papaparse` with `header: false` and `skipEmptyLines: true`.

- [ ] **Step 1: Write the failing tests:**

```ts
it('returns Sarawak evidence with an income range for the confirmed limit', async () => {
  const res = await app.request(`/api/projects/${id}/population/public`, { method: 'PUT', body: JSON.stringify({ states: ['SWK'] }), headers: { 'content-type': 'application/json' } });
  const body = await res.json();
  expect(body.states[0]).toMatchObject({ code: 'SWK', shareBelow: { lowerPct: expect.any(Number), upperPct: expect.any(Number) } });
  expect(body.states[0].unknowns).toContain('How many of these households can use the app');
});
it('lists rejected CSV rows with row numbers', async () => { /* upload messy.csv from Task 7 cases; expect rejected [{ row: 1, reason: 'Household income is empty' }] */ });
it('refuses an empty state list', async () => { /* expect 400 { error: 'Pick at least one state or territory.' } */ });
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(api): public and private population".

---

### Task 11: Test runs

**Files:**
- Create: `apps/api/src/services/ai/testArchitect.ts`, `services/ai/citizenReasoner.ts`, `features/testRuns/index.ts`, `testRunRoutes.ts`, `testRunLoop.ts`
- Test: `features/testRuns/testRunLoop.test.ts`

**Interfaces:**
- Consumes: Tasks 4 to 6 core functions; `callForJson`, `startJob`.
- Produces: `proposeEdgeCases(input: { model: PolicyModel; uncovered: Situation[]; issues: Issue[]; existing: string[] }): Promise<Result<{ data: { citizens: CitizenProposal[] }; call: AiCall }>>`. Tier `reasoning`, `maxTokens` 5000. At most 12 citizens. Each proposal has `name`, `story` of one or two sentences, and facts for the fixed keys, every value restricted to the factor levels. It must target uncovered situations first, then unusual but realistic stories such as bedridden, a caregiver, a remote longhouse or a recently widowed person.
- Produces: `judgeUnknown(input: { model: PolicyModel; citizen: Citizen; journey: Journey }): Promise<Result<{ data: { assessment: 'likely_route' | 'likely_blocked' | 'cannot_tell'; reasoning: string; clauseIds: ClauseId[] }; call: AiCall }>>`. Tier `fast`, `maxTokens` 800. It is only called for journeys with cause `policy_unclear`, at most 6 per run.
- Produces: `runTest(project: Project, emit, signal): Promise<Result<Run>>`.
  - **Round 1:** `generatePairwise` → `casesToCitizens` → `runJourney` for all of them.
  - **Rounds 2 and 3:** if `measureCoverage` still has uncovered situations, or it is round 2, call `proposeEdgeCases`, convert the proposals to citizens with code-assigned sources (`assumed`, never `data`), and run them.
  - **Private mode:** the population rows from `rowsToCitizens` are the round 1 citizens, and rounds 2 and 3 still add edge cases.
  - **After each round:** `groupIssues`, `measureCoverage`, then emit progress `{ round, citizensTested, issues: { confirmed, judgement }, coverage, situationCells }`.
  - **Judgement:** `judgeUnknown` turns `policy_unclear` journeys into `judgement` issues with an `aiNote`.
  - **Stop reasons:** "All situations tested", "3 rounds done", "Cost limit reached", "Cancelled", or the `parseError` message. A failed AI call ends the run as `incomplete` and keeps every finished journey.
  - **Saving:** citizens are added to `project.suite`, each with its `round`.
- Produces: `situationCells(model: PolicyModel, citizens: Citizen[], journeys: Journey[]): { income: 'below' | 'at' | 'above'; access: 'app' | 'counter_only' | 'none' | 'unknown'; count: number; worst: Outcome | null; citizenIds: string[] }[]`, exactly 12 cells, the Situation Map data. The worst outcome is ranked `blocked` > `unknown` > `excluded` > `route_open`.
- Routes: `POST /api/projects/:id/runs` returns `{ jobId }`; `GET /api/projects/:id/runs/:runId`.

- [ ] **Step 1: Write the failing tests**, with the AI services mocked:

```ts
it('round 1 runs without any AI call and covers every measurable pair', async () => { /* fixture model, architect mock returns []; expect run.coverage.uncovered length 0 after round 1, architect called once (round 2) */ });
it('never lets the AI mark a fact as from data', async () => { /* architect returns fact with source 'data'; expect stored source 'assumed' */ });
it('ends incomplete and keeps journeys when sign-in expires', async () => { /* architect returns fail(..., 'auth_expired'); expect status 'incomplete', stopReason contains 'aws sso login', journeys length > 0 */ });
it('ends the round early when Bedrock keeps throttling', async () => { /* architect returns fail(..., 'throttled'); expect status 'incomplete', stopReason 'The AI service is busy. Partial results are saved.' */ });
it('builds 12 situation cells with the worst outcome', async () => { /* fixture V1: cell below/none has worst 'blocked' */ });
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Live check** on the SKAS project with Sarawak selected. Expected: 3 or fewer rounds, at least one critical issue on the acknowledgement clause, and a total cost printed under USD 1.00.
- [ ] **Step 6:** Commit "feat(api): test runs with pairwise round, AI edge cases, live progress".

---

### Task 12: Issues, explanations and fix proposals

**Files:**
- Create: `apps/api/src/services/ai/issueExplainer.ts`, `services/ai/fixProposer.ts`, `features/issues/index.ts`, `issueRoutes.ts`
- Test: `features/issues/issueRoutes.test.ts`

**Interfaces:**
- Produces: `answerAboutIssue(input: { issue: Issue; clause: Clause; witnesses: { citizen: Citizen; journey: Journey }[]; question: string }): Promise<Result<{ data: { answer: string; clauseIds: ClauseId[] }; call: AiCall }>>`. Tier `fast`, `maxTokens` 700. It answers only from the given clause and journeys, and otherwise says it doesn't know.
- Produces: `proposeFix(input: { issue: Issue; model: PolicyModel }): Promise<Result<{ data: { clauseId: ClauseId; newText: string; expectedEffect: string; tradeoff: string; suggestedIntents: ChangeIntent[] }; call: AiCall }>>`. Tier `reasoning`, `maxTokens` 1500.
- Routes:
  - `GET /api/projects/:id/issues` returns issues sorted by critical, medium, low, then id, plus `impact` for public mode. The impact text is built by code, for example "About 40% of Sarawak households qualify on income. This issue blocks those who also can't use the app. How many that is hasn't been measured."
  - `GET /api/projects/:id/issues/:issueId` returns the issue, the clause and witnesses with journeys.
  - `POST .../issues/:issueId/ask` with `{ question }`. The question is limited to 500 characters.
  - `POST .../issues/:issueId/fix` returns `{ jobId }`. The result is stored as a suggestion, not a version.
  - `POST .../issues/:issueId/mark-fixed` only succeeds when the latest retest shows no witness still blocked by that key. It records an approval. Otherwise it returns `409` with `{ error: 'Retest first. Some citizens are still blocked by this clause.' }`.

- [ ] **Step 1: Write the failing tests:**

```ts
it('sorts critical issues first', async () => { /* seed 1 low, 1 critical; expect order */ });
it('refuses mark-fixed before a passing retest', async () => { /* expect 409 with the exact message */ });
it('rejects a question longer than 500 characters', async () => { /* expect 400 { error: 'Keep the question under 500 characters.' } */ });
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(api): issues, ask about an issue, AI fix proposals".

---

### Task 13: Revisions and retest

**Files:**
- Create: `apps/api/src/features/revisions/index.ts`, `revisionRoutes.ts`, `revisionWorkflow.ts`
- Modify: `apps/api/src/services/ai/policyReader.ts`, adding `rereadClauses`
- Test: `features/revisions/revisionWorkflow.test.ts`

**Interfaces:**
- Produces: `rereadClauses(model: PolicyModel, edited: Clause[]): Promise<Result<{ data: ReadingChunk; call: AiCall }>>`. It reads only the edited clauses with the rest of the model as context.
- Produces: `createVersion(project: Project, input: { edits: { clauseId: ClauseId; newText: string }[]; intents: ChangeIntent[]; note?: string }, emit): Promise<Result<PolicyVersion>>`. It copies the latest confirmed model, replaces the clause texts, rereads them, and runs `checkReading` on the edited clauses. New questions must be answered and confirmed through the same `/questions` and `/confirm` endpoints, scoped to the new version.
- Produces: `retest(project: Project, toVersion: number): Result<RetestResult>`. No AI. Every citizen in `project.suite` is replayed with `runJourney` on both versions, then `compareVersions` runs, `groupIssues` updates statuses, and `reopened` is set when a `fixed` key gets witnesses again.
- Produces: `POST /api/projects/:id/versions/:v/discover` returns `{ jobId }`. It runs one architect round on the new version to find new issues and adds those citizens to the suite.
- Routes: `POST /api/projects/:id/versions` returns `{ jobId }`; `POST /api/projects/:id/versions/:v/retest` returns `RetestResult`; `POST /api/projects/:id/retests/:index/decide` with `{ citizenId, decision: 'approve' | 'reject' }` records the officer's decision on each side effect or intended change.

- [ ] **Step 1: Write the failing tests**, with `rereadClauses` mocked to return the fixture V2 and V3 rules:

```ts
it('V2 fixes H2, V3 shows H7 as a side effect, without calling the AI on retest', async () => {
  const v2 = await createVersion(project, { edits: [{ clauseId: '10', newText: '... the app or an authorised counter ...' }], intents: ['add_route'] }, noop);
  expect(retest(project, 2)).toMatchObject({ ok: true, data: { counts: { fixed: 1, side_effect: 0 } } });
  await createVersion(project, { edits: [{ clauseId: '10', newText: '... an authorised counter ...' }], intents: ['add_route'] }, noop);
  const r3 = retest(project, 3);
  expect(r3.ok && r3.data.transitions.find(t => t.citizenId === 'H7')?.kind).toBe('side_effect');
  expect(bedrockSpy).not.toHaveBeenCalledWith(expect.objectContaining({ purpose: 'retest' }));
});
it('reopens a fixed issue when it comes back', async () => { /* mark CZ-001 fixed after V2, V3 re-blocks H2-like citizen → status reopened */ });
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(api): versions, replay retest, discovery round".

---

### Task 14: Report

**Files:**
- Create: `apps/api/src/services/ai/reportWriter.ts`, `features/reports/index.ts`, `reportRoutes.ts`
- Test: `features/reports/reportRoutes.test.ts`

**Interfaces:**
- Produces: `writeReport(facts: ReportFacts): Promise<Result<{ data: { summary: string; recommendations: string[] }; call: AiCall }>>`. Tier `reasoning`, `maxTokens` 2000. `ReportFacts` holds only verified data:
  - issues with severity, status and witness counts
  - retest counts
  - coverage
  - evidence and data sources
  - approvals
  - limits
- Produces: `GET /api/projects/:id/report`. It returns `{ sections }` where every number comes from the project, and only the summary and recommendations come from the AI, marked `aiWritten: true`. The sections, in order:
  1. Summary
  2. Policy and versions
  3. Who was tested
  4. Issues by severity
  5. Examples
  6. Changes and retest results
  7. What we did not test
  8. Limits of the evidence
  9. Sign-off record
- Produces: `POST /api/projects/:id/report` returns `{ jobId }`.

- [ ] **Step 1: Write the failing test:**

```ts
it('builds every number from project data and marks AI text', async () => {
  const body = await (await app.request(`/api/projects/${id}/report`)).json();
  expect(body.sections.map((s: any) => s.title)).toEqual(['Summary', 'Policy and versions', 'Who was tested', 'Issues by severity', 'Examples', 'Changes and retest results', 'What we did not test', 'Limits of the evidence', 'Sign-off record']);
  expect(body.sections[0].aiWritten).toBe(true);
  expect(body.sections[3].aiWritten).toBe(false);
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(api): impact report with sign-off record".

---

### Task 15: Example project

**Files:**
- Create: `apps/api/src/features/projects/exampleSeed.ts`, `apps/api/fixtures/skas-2026/project.json`, `apps/api/scripts/exportExample.ts`
- Test: `features/projects/exampleSeed.test.ts`

**Interfaces:**
- Produces: `POST /api/projects/example`. It copies `fixtures/skas-2026/project.json` into a new project with a fresh id, `isExample: true` and the name "SKAS 2026 example".
- Produces: `exportExample.ts <projectId>`. It writes a live project's JSON to the fixture path after removing absolute file paths.
- Contents of the example, made from a real run:
  - V1 confirmed.
  - Sarawak and Selangor selected.
  - One full run.
  - V2 is the tempting quick fix: "Recipients must acknowledge at an authorised counter of the Welfare Department of Sarawak or a Talikhidmat Centre." It replaces the app instead of adding to it, with intent "Add another way to complete a step". Retest: Bob is fixed, but people who use the app and live far from a counter are now blocked. That is the side effect the demo shows.
  - V3 is the right fix: "through the S Pay Global app or at an authorised counter". Retest: Bob is still fixed and there are no side effects.
  - V2 is labelled honestly. If the AI proposed it, it keeps its "Suggested by AI" record. If the officer typed it, it doesn't. Never show a typed change as AI-written.

- [ ] **Step 1: Write the failing test:**

```ts
it('opens the example without any Bedrock call', async () => {
  const res = await app.request('/api/projects/example', { method: 'POST' });
  expect(res.status).toBe(201);
  expect(bedrockSpy).not.toHaveBeenCalled();
  const p = await res.json();
  expect(p.versions).toHaveLength(3);
  expect(p.retests[0].counts.side_effect).toBeGreaterThan(0);   // V1 to V2, the counter-only quick fix
  expect(p.retests[1].counts.side_effect).toBe(0);              // V2 to V3, app or counter
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `exampleSeed.ts`. Produce the fixture by running the flow live once through the web app after Task 21, then running `npx tsx apps/api/scripts/exportExample.ts <id>`. Until then, the fixture is built by hand from the core test fixtures so the test passes.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(api): SKAS 2026 example project".

---

**Tasks 16 to 22 are the screens.** Each task lists what a screen must contain and do. Where things sit and how they look is open: follow the design process in Section 2 and show the layout before building.

### Task 16: Web foundation and shared components

**Files:**
- Create: `apps/web/src/config/env.ts`, `constants/theme.ts`, `constants/copy.ts`, `services/apiClient.ts`, `services/projectApi.ts`, `services/policyApi.ts`, `services/populationApi.ts`, `services/runApi.ts`, `services/issueApi.ts`, `services/revisionApi.ts`, `services/reportApi.ts`, `hooks/useProject.ts`, `hooks/useJobEvents.ts`, `navigation/routes.tsx`
- Create components: `AppShell`, `StepNav`, `OutcomeTag`, `SeverityBadge`, `FactTag`, `ClauseQuote`, `CitizenCard`, `SituationMap`, `AiSuggestion`, `EmptyState`, each in its own folder with a `.tsx` file
- Test: `services/apiClient.test.ts`, `components/SituationMap/SituationMap.test.tsx`, `components/CitizenCard/CitizenCard.test.tsx`, using Vitest and Testing Library

**Interfaces:**
- Produces: `apiGet<T>(path: string): Promise<Result<T>>`, `apiSend<T>(method: 'POST' | 'PUT' | 'PATCH', path: string, body?: unknown | FormData): Promise<Result<T>>`. A 20 s timeout. Error bodies `{ error }` become `fail(error)`.
- Produces: `useJobEvents(jobId: string | null): { events: JobEvent[]; status: 'idle' | 'running' | 'done' | 'failed'; last?: JobEvent }`, using `EventSource` on `/api/jobs/:id/events`.
- Produces: `<StepNav projectId current />`. Each of the 7 steps is `done`, `current`, `locked` or `ready`, derived from the project. Locked steps show the line that unlocks them, for example "Confirm the reading to unlock".
- Produces:
  - `<OutcomeTag outcome />` shows icon plus word from `copy.ts`.
  - `<SeverityBadge severity />` shows icon plus word.
  - `<FactTag source />` shows "From data", "Assumed for this test" or "Unknown". The Unknown tag stays readable without colour.
  - `<ClauseQuote clauseId text page />` shows quoted policy text in the policy-text style, with its clause number and page.
  - `<AiSuggestion>` visibly marks content the AI proposed with a "Suggested by AI" tag.
- Produces: `<CitizenCard citizen journey />`. The left column shows facts with tags and the code labels from `describeCitizen`. The right column is a vertical journey timeline; the failing step is highlighted, with its `ClauseQuote`.
- Produces: `<SituationMap cells onSelect />`. A 3 × 4 grid with row and column headers in plain words: "Under the income line", "At the line", "Over the line"; "App works", "No app, counter nearby", "No app, no counter", "Access unknown". Each cell shows its count and its worst outcome with an icon and word. An empty cell says "Not tested yet". Cells update live as events arrive; any animation respects `prefers-reduced-motion`. How the map looks is open.
- Before any styling: get the design direction from Section 2 approved, then put its tokens in `constants/theme.ts` and the Tailwind `@theme`.

- [ ] **Step 1: Write the failing tests:**

```tsx
it('shows Blocked with an icon and the word, not colour alone', () => {
  render(<SituationMap cells={[{ income: 'below', access: 'none', count: 2, worst: 'blocked', citizenIds: ['a', 'b'] }]} onSelect={() => {}} />);
  const cell = screen.getByRole('button', { name: /Under the income line, No app, no counter: 2 citizens, Blocked/ });
  expect(cell).toBeInTheDocument();
});
it('highlights the failing step and quotes the clause', () => { /* CitizenCard with H2 V1 journey; expect text 'clause 10' and aria-current="step" on the failing step */ });
it('turns an error body into a Result', async () => { /* mock fetch 409 { error: 'Answer every question first.' }; expect { ok: false, error: 'Answer every question first.' } */ });
```

- [ ] **Step 2:** Run `npm -w apps/web run test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(web): foundation, API client, shared components".

---

### Task 17: Home and Prepare screens

**Files:**
- Create: `apps/web/src/features/home/index.ts`, `HomeScreen.tsx`, `UploadDropzone.tsx`
- Create: `apps/web/src/features/prepare/index.ts`, `PrepareScreen.tsx`, `ReadingCheckBar.tsx`, `ClauseRow.tsx`, `QuestionCard.tsx`
- Test: `e2e/prepare.spec.ts` with Playwright, against the example project and a mocked reading job

**Must contain and do:**
- **Home:**
  - The heading is "Test a policy before it reaches people".
  - The main action is a PDF dropzone, "Drop a policy PDF here, or choose a file". There is also the secondary action "Open the SKAS 2026 example".
  - A list of past projects shows name, date and current step.
  - Empty list text: "Your tests will appear here."
  - Wrong file type text: "Only PDF files can be tested for now."
- **Prepare:**
  - **While reading:** a progress line from job events, for example "Reading clauses 1 to 12".
  - **The reading check bar:** shows "13 of 13 clauses read" with one chip per clause. ✓ means "Turned into a rule", ○ means "No rule needed", ? means "Needs your answer". Clicking a chip scrolls to the clause.
  - **Each clause** is shown as its `ClauseQuote` together with "What I understood": `plainSummary` plus one plain line per rule, each rule with a `FactTag`-style source tag, "From the document" or "From your answer".
  - **Question cards:** the clause quote, the question, and three buttons: "Yes, that's right" when there is a `proposedReading`, "Clarify", which opens a text field, and "Not sure".
  - **Always reachable:** "2 questions left" and the primary button "Confirm this reading". The button is disabled until 0 are left, with that reason shown next to it.
  - **A scanned PDF** shows the message from Task 9 with "Choose another file".

- [ ] **Step 1: Write the failing e2e test:**

```ts
test('confirm stays locked until every question is answered', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Open the SKAS 2026 example' }).click();
  await page.getByRole('link', { name: /Prepare/ }).click();
  await expect(page.getByText('13 of 13 clauses read')).toBeVisible();
  // the example has V1 confirmed; start a fresh upload with the mocked job to see questions
});
```

- [ ] **Step 2:** Run `npx playwright test e2e/prepare.spec.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Open the screen at 1440 px and 1024 px widths, check keyboard focus is visible on every control, and take a screenshot for review.
- [ ] **Step 6:** Commit "feat(web): home and prepare".

---

### Task 18: Population screen

**Files:**
- Create: `apps/web/src/features/population/index.ts`, `PopulationScreen.tsx`, `PlacePicker.tsx`, `EvidencePanel.tsx`, `CsvMapping.tsx`
- Test: `PlacePicker.test.tsx`

**Must contain and do:**
- **The choice:** "Public data" or "Our own list", each with one line of explanation. Public: "Test against official DOSM statistics for the places you choose." Own list: "Upload your organisation's list as a CSV. Rows stay on this computer."
- **The place picker:** all 16 places, each selectable on its own.
  - West: PLS KDH PNG PRK KTN TRG PHG SGR KUL PJY NSN MLK JHR. East: LBN SBH SWK.
  - Shortcuts: "Whole Malaysia", "West", "East", "Clear". These share the same selection state as the places.
  - The count line reads, for example, "3 places selected. Citizens: decided automatically."
  - If it is drawn as a map, draw it in code. Do not use a GeoJSON file with an unclear licence.
- **The evidence panel**, for the focused state:
  - Households, with year and source.
  - "About 4 in 10 households here earn under RM4,670 a month", with the range and source.
  - Internet access, with year and source.
  - "What we don't know", listing the unknowns.
  - Every number carries a `FactTag source="data"`.
- **CSV:** a dropzone, then a mapping table of column, sample values and a dropdown of fact names in plain words, pre-filled by `guessMapping`. Then a quality summary: "1,240 rows. 12 rows can't be used", with an expandable list of row numbers and reasons. Then "Use this list".
- **Primary button:** "Start testing".

- [ ] **Step 1: Write the failing test:**

```tsx
it('West selects the 13 peninsula places and the count updates', async () => {
  render(<PlacePicker selected={[]} onChange={spy} />);
  await user.click(screen.getByRole('button', { name: 'West' }));
  expect(spy).toHaveBeenLastCalledWith(expect.arrayContaining(['PLS', 'JHR', 'KUL', 'PJY']));
  expect(spy.mock.lastCall[0]).toHaveLength(13);
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(web): population with place picker, evidence and CSV mapping".

---

### Task 19: Live test screen

**Files:**
- Create: `apps/web/src/features/testRun/index.ts`, `TestRunScreen.tsx`, `ActivityFeed.tsx`, `RunCounters.tsx`
- Test: `TestRunScreen.test.tsx`

**Must contain and do:**
- **Header:** "Round 2 of 3: looking for edge cases", or "Round 1 of 3: checking every combination".
- **Centrepiece:** the `SituationMap`, fed by progress events. Clicking a cell lists its citizens, each with an `OutcomeTag`.
- **Counters:**
  - "46 of 52 situations tested"
  - "5 with no data"
  - "38 citizens tested"
  - "Issues: 3 confirmed, 1 needs your judgement"
  - "RM spent" with a USD to MYR rate fixed at 4.7 in `constants`
- **Activity feed:** plain sentences from progress events, newest at top, keeping the last 50. For example: "Aminah, 67, Kuching: Blocked at clause 10."
- **Buttons:** "Stop test" while running. "See issues" when done. "Resume" when incomplete, which starts a new run.
- **Incomplete state:** a banner with the `stopReason` text.

- [ ] **Step 1: Write the failing test:**

```tsx
it('shows the sign-in message and Resume when a run is incomplete', () => {
  render(<TestRunScreen events={[{ type: 'failed', kind: 'auth_expired', message: 'Your AWS sign-in has expired. Run aws sso login --profile civic-zero, then press Resume.' }]} />);
  expect(screen.getByText(/aws sso login --profile civic-zero/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(web): live test screen with situation map".

---

### Task 20: Issues and investigation

**Files:**
- Create: `apps/web/src/features/issues/index.ts`, `IssuesScreen.tsx`, `IssueRow.tsx`, `IssueDetail.tsx`, `AskAboutIssue.tsx`
- Test: `IssuesScreen.test.tsx`

**Must contain and do:**
- **The impact line** is shown first in public mode, from the API text.
- **Filters:** severity, type ("Confirmed by rules", "Needs your judgement"), status.
- **Each row:**
  - `SeverityBadge`
  - the title
  - a clause chip
  - "Affects 12 test citizens"
  - the type tag
  - status
- **The detail view** has its own link, so it can be shared:
  - title and severity
  - the `ClauseQuote`
  - "Who this affects", a witness list
  - the selected witness's `CitizenCard`
  - for judgement issues: the AI note inside `AiSuggestion`, with "This is the AI's view. Rules couldn't decide this case."
  - "Ask about this issue", a text box with the answer below it inside `AiSuggestion`
  - the primary button "Suggest a fix", which goes to Refine with this issue preloaded
- **Empty state:** "No issues found in what we tested. Check What we did not test before you rely on this."

- [ ] **Step 1: Write the failing test:**

```tsx
it('shows the empty state with the coverage warning', () => {
  render(<IssuesScreen issues={[]} />);
  expect(screen.getByText('No issues found in what we tested. Check What we did not test before you rely on this.')).toBeVisible();
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(web): issues list and investigation".

---

### Task 21: Refine and Retest

**Files:**
- Create: `apps/web/src/features/revisions/index.ts`, `RefineScreen.tsx`, `ClauseEditor.tsx`, `IntentPicker.tsx`, `RetestScreen.tsx`, `TransitionTable.tsx`
- Test: `RetestScreen.test.tsx`

**Must contain and do:**
- **Refine:**
  - The original clause as `ClauseQuote` and an editable copy for the new text, both visible at once.
  - "Suggest a wording" calls the fix job. The result appears in `AiSuggestion` with its expected effect and tradeoff, and three buttons: "Use this wording", "Edit it" and "Dismiss".
  - `IntentPicker` asks "What should this change do?" with checkboxes:
    - "Add another way to complete a step"
    - "Change who qualifies"
    - "Make the wording clearer"
  - One must be picked. There is an optional note.
  - The primary button is "Create version 2 and retest". Questions from the reread appear inline before the retest runs.
- **Retest:**
  - **Side effect banner:** shown first when any side effects or intended changes exist, for example "This change removes 1 household that could claim before." It lists the citizens, each with "This is intended" and "Undo this change" buttons, which record decisions.
  - **Four summary counts:** Fixed, Still broken, Side effects of your change, New issues.
  - **`TransitionTable`:** citizen, before `OutcomeTag`, arrow, after `OutcomeTag`, kind. Sorted with side effects first.
  - **Clause diff:** an inline view with deleted words struck through and added words underlined, both in the policy-text style.
  - **Buttons:** "Look for new issues", which runs the discovery job, and "Mark fixed" next to each fixed issue.

- [ ] **Step 1: Write the failing test:**

```tsx
it('puts the side effect banner above the summary and names Siti', () => {
  const run = (ch: Channel[], v: number) => fixtureCitizens().map(c => runJourney(fixtureModel(ch), v, c));
  const result = compareVersions({ before: run(['app', 'counter'], 2), after: run(['counter'], 3), intents: ['add_route'] });
  render(<RetestScreen result={result} citizens={fixtureCitizens()} />);
  const banner = screen.getByRole('alert');
  expect(banner).toHaveTextContent('This change removes 1 household that could claim before.');
  expect(within(banner).getByText(/Siti/)).toBeVisible();
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(web): refine with AI wording and retest with side-effect review".

---

### Task 22: Report screen and print

**Files:**
- Create: `apps/web/src/features/report/index.ts`, `ReportScreen.tsx`, `print.css`
- Test: `ReportScreen.test.tsx`

**Must contain and do:**
- **Content:** a readable document page with the 9 sections from Task 14.
- **AI-written parts:** sections marked `aiWritten` carry the `AiSuggestion` mark on screen and a small "Written by AI from the verified results above" line in print.
- **Saving:** "Save as PDF" calls `window.print()`. `print.css` hides the app shell, sets A4 margins of 18 mm, keeps tables from splitting across pages, and prints outcome icons with their words.
- **Generating:** "Write the summary" runs the report job.

- [ ] **Step 1: Write the failing test:**

```tsx
it('labels AI-written sections', () => {
  render(<ReportScreen report={{ sections: [{ title: 'Summary', aiWritten: true, body: 'x' }] }} />);
  expect(screen.getByText('Suggested by AI')).toBeVisible();
});
```

- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "feat(web): report and print to PDF".

---

### Task 23: End-to-end pass, example fixture and README

**Files:**
- Create: `e2e/fullFlow.spec.ts`
- Modify: `apps/api/fixtures/skas-2026/project.json`, regenerated from a live run
- Modify: `README.md`

- [ ] **Step 1:** Write `e2e/fullFlow.spec.ts`. It opens the example, then visits each of the 7 steps, checks each heading is visible, opens issue `CZ-001`, sees `clause 10` in the citizen card, sees the side effect banner on the Version 2 retest, and sees no banner on the Version 3 retest.
- [ ] **Step 2:** Run with the API in example mode. Expected: PASS.
- [ ] **Step 3: Live run.** Sign in, upload `skas-2026/policy.pdf`, answer the questions, pick Sarawak and Selangor, run the test and open the top issue. Use "Suggest a wording" on the acknowledgement clause. Create V2 as the counter-only quick fix from Task 15, from the AI's suggestion if it proposes that, otherwise typed by hand, and retest. Then create V3 as "app or counter" and retest. Then run `npx tsx apps/api/scripts/exportExample.ts <id>`. Rerun Step 2. Expected: PASS.
- [ ] **Step 4:** Write the README in the five parts from the coding-structure skill:
  1. What the app does
  2. How to run it: `aws sso login --profile civic-zero`, `npm install`, `npm run datapack`, `npm run dev`, `npm test`
  3. The folder map
  4. One request traced, `POST /api/projects/:id/runs` → `testRunRoutes.ts` → `testRunLoop.ts` → `@civic/core` `runJourney` and `bedrockService.callForJson` → `projectStore.saveProject`
  5. Where new code goes
- [ ] **Step 5:** Run `npm test` and `npm run lint`. Expected: all green, zero boundary violations.
- [ ] **Step 6:** Commit "chore: full flow e2e, refreshed example, README".

---

## Section 5: Schedule

| When | Tasks | Checkpoint |
|---|---|---|
| Sat 18:30 to Sun 02:00 | 1 to 8 | `npm test` green in core and api, Bedrock smoke prints both tiers |
| Sun 09:00 to 14:00 | 9 to 15 | live SKAS reading, run, issues, V2 retest all work through curl |
| Sun 14:00 to 23:00 | 16 to 19 | Home to Test screens working against the live API |
| Mon 09:00 to 16:00 | 20 to 23 | full flow in the browser, example fixture refreshed |
| Mon 16:00 to 18:00 | polish pass on copy, empty and error states, focus styles | feature freeze at 18:00 |

The groupmate's best entry points on Sunday are Tasks 17 to 20, following the design process in Section 2, once Task 16 is merged.

---

## Self-Review Notes

- **Spec coverage:** All six master-plan use cases are covered: test a draft (Tasks 9, 11), construct a population (Task 10), compare places (the multi-select place picker plus per-state evidence), investigate citizens (Tasks 12, 20), amend and retest (Tasks 13, 21), and export (Tasks 14, 22). Deferred from the master plan on purpose: OCR, DOCX, TXT, the S3 connector, the reusable population library, Settings, statistical synthesis and AWS deployment.
- **Type names** checked across tasks: `runJourney`, `groupIssues`, `compareVersions`, `measureCoverage`, `situationCells`, `callForJson`, `startJob`, `PolicyModel`, `Journey`, `Issue`, `RetestResult`, `Situation`, `CoverageReport`.
- **Review Focus** items each have a test in Tasks 8, 9, 10 and 11.
