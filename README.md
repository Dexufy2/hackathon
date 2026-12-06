# Civic Zero

A local web app where a Malaysian policy officer uploads a draft aid policy as a PDF, checks how the AI read each clause, tests it against synthetic citizens grounded in official DOSM public data or their own private CSV list, investigates who gets blocked and why, revises clauses and replays the exact same citizens to catch fixes and side effects, and writes an A4 impact report.

The AI (Amazon Bedrock) reads the PDF, proposes edge cases, explains issues, suggests alternative wording, and writes the report summary. It never decides an outcome: every outcome comes from the deterministic rules engine in `@civic/core`, so retests make no AI calls and results are repeatable.

## How to run it

Needs Node 22.12 or newer and the AWS CLI configured with the `civic-zero` SSO profile.

```sh
aws sso login --profile civic-zero   # repeat when Bedrock calls fail with auth_expired
npm ci
npm run datapack                     # fetches DOSM tables into apps/api/data
npm run dev                          # API on :8787, web on :5173
npm test                             # Vitest in every workspace
npm run lint                         # ESLint, including layer boundaries
npm run e2e                          # Playwright end-to-end tests at 1440 and 1280
```

Copy `.env.example` to `.env` to change the AWS profile, region (`ap-southeast-5` by default), spending limit, or local ports. No AWS access keys are ever stored in this repo.

For a compiled local run, use `npm run build` and `npm start`. The SAM deployment guide covers the public landing page, private workspaces, offline verification, and release and rollback procedures. [AWS deployment](docs/deployment/aws-deployment.md)

## Folder map

| Folder | Holds |
|---|---|
| `packages/core` | `@civic/core`: every rule that decides an outcome (`runJourney`, `groupIssues`, `compareVersions`, `measureCoverage`, `situationCells`, DOSM evidence, CSV parsing). Pure TypeScript, no AI, no I/O. `src/types` for shapes and schemas, `src/utils` for logic. |
| `apps/api` | Hono server on Node. `src/config` reads env, `src/services` owns Bedrock, PDF extraction, storage, data pack and jobs, `src/utils` holds pure helpers, and `src/features` holds one folder per feature behind an `index.ts` door. |
| `apps/web` | React + Vite frontend. `src/features` per screen, `src/components` shared UI, `src/services` API calls, `src/hooks`, `src/constants`, `src/utils`, `src/types`, `src/navigation`, `src/config`. |
| `scripts` | One-off tooling such as `buildDataPack.ts` for building the DOSM public data pack. |
| `e2e` | Playwright end-to-end flows and mocked API helpers (`mockApi.ts`, `exampleApi.ts`, `prepare.spec.ts`, `fullFlow.spec.ts`). |
| `docs/plans` | The architecture and build plans. |

## One request traced

A test run on the local Node server follows these steps.

1. `POST /api/projects/:id/runs` enters `apps/api/src/features/testRuns/testRunRoutes.ts`, which calls `startTestRun(id)` and returns `{ jobId }` (or `404`/`409` on a missing or busy project).
2. `apps/api/src/features/testRuns/testRunLoop.ts` validates that the reading is confirmed and a population is chosen, opens a background job via `jobService.startJob`, and runs up to 3 rounds:
   - Round 1 builds pairwise synthetic citizens (or loads the private CSV rows) in code; rounds 2 and 3 ask `testArchitect.proposeEdgeCases` → `bedrockService.callForJson` for up to 12 edge-case citizens (passing only counts, uncovered situations, and rule text — never raw private CSV rows).
   - Every citizen is evaluated deterministically by `@civic/core`'s `runJourney`; unclear journeys may be sent to `citizenReasoner.judgeUnknown` → `bedrockService.callForJson` to raise "Needs your judgement" issues.
   - `groupIssues`, `measureCoverage`, and `situationCells` in `@civic/core` update the issue register, coverage counts, and Situation Map.
3. After each round, `testRunLoop.ts` saves the run, suite, issues, and `aiLog` through `projectStore.updateProject` → `projectStore.saveProject` (atomic temp-file write + rename) and emits a progress event over SSE (`GET /api/jobs/:jobId/events`).

## Where new code goes

- **A rule or calculation that decides an outcome:** `packages/core/src/utils`, exported by name from `packages/core/src/index.ts`, with a `.test.ts` file beside it.
- **A Bedrock, file, PDF, or HTTP call:** a service in `apps/api/src/services` returning `Result` (never throwing to callers), with timeouts and input validation.
- **A new API endpoint:** the feature folder it belongs to under `apps/api/src/features/<name>`, exported only through that feature's `index.ts`.
- **A new screen or step:** `apps/web/src/features/<name>`, exported through its `index.ts` and wired in `apps/web/src/navigation`.
- **UI copy:** `apps/web/src/constants/copy.ts` holds all screen words in plain English, except words shared by both API and web (such as `EVIDENCE_UNKNOWNS`), which live in `@civic/core`.

A feature never imports a sibling feature, and only services read `config`; `npm run lint` enforces every boundary rule.
