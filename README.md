# Civic Zero

Civic Zero is a live web application on AWS (Malaysia, `ap-southeast-5`) where a Malaysian policy officer uploads a draft aid policy (PDF, Word, text, or Markdown), reviews how the AI read each clause, and tests it against synthetic citizens grounded in official DOSM public data or their own private CSV list. Officers investigate who gets blocked and why, revise policy clauses and replay the same citizens to catch fixes and side effects, and export an A4 impact report.

The AI (Amazon Bedrock) reads the PDF, proposes edge cases, explains issues, suggests alternative wording, and writes the report summary. The deterministic rules engine in `@civic/core` decides who is covered and who can claim. The AI citizen simulation can only make a result stricter: it can mark a citizen who passed every check as Blocked or Unclear, and only when it names the clause and the reason. It can never make anyone eligible. Population estimates and version retests use the rules engine alone, so replaying the same citizens makes no AI calls and gives repeatable results. Only the clauses an officer edits are read again by the AI.

- **Production:** https://d1rivuayqi1a5o.cloudfront.net (`main` → stack `civic-zero`)
- **Development:** https://d26n52rcciw7gb.cloudfront.net (`development` → stack `civic-zero-dev`)
- **Docs:** [Architecture](docs/architecture.md) · [Model choice](docs/model-choice.md) · [Blind grading rubric](docs/model-choice-rubric.md) · [AWS deployment](docs/deployment/aws-deployment.md) · [Readiness setup](docs/deployment/readiness-setup.md) · [Incident runbook](docs/deployment/readiness-setup.md#7-demo-day-troubleshooting-and-incident-runbook) · [Evidence](docs/evidence/README.md)

## Architecture at a glance

```mermaid
flowchart LR
  User["Policy Officer (Browser)"] --> CF["CloudFront + S3 SPA"]
  User --> Cognito["Cognito Hosted UI"]
  User --> APIGW["API Gateway (REST, prod)"]
  APIGW --> ApiFn["API Lambda (Hono)"]
  ApiFn --> Worker["Worker Lambda (async)"]
  ApiFn --> Store["DynamoDB + Private S3"]
  Worker --> Store
  Worker --> Core["@civic/core (Deterministic Rules)"]
  Worker --> Bedrock["Amazon Bedrock"]
```

See [docs/architecture.md](docs/architecture.md) for the full one-page architecture, data residency, and security/cost controls.

## AI models

Every Bedrock call uses cross-Region inference profiles from `ap-southeast-5` (`apps/api/src/config/env.ts`):

| Model ID | Tier | Used for |
| --- | --- | --- |
| `global.anthropic.claude-sonnet-4-6` | `reading`, `reasoning` | Policy clause reading & answer rewrites (`policyReader`), edge-case citizen discovery (`testArchitect`), fix and coordinated amendment proposals (`fixProposer`, `amendmentProposer`), and impact report summaries (`reportWriter`). *(Reading uses Sonnet 4.6 while the sandbox account refuses Sonnet 5.5.)* |
| `global.anthropic.claude-haiku-4-5-20251001-v1:0` | `fast` | Scanned/visual PDF page transcription (`pdfService`), boilerplate section pre-filter (`sectionFilter`), unclear-journey judgement (`citizenReasoner`), and Ask AI issue Q&A (`issueExplainer`). |
| `global.amazon.nova-2-lite-v1:0` | `sim` | Synthetic citizen simulation (`citizenSimulator`). |

Why these models: Sonnet 4.6 does the work that needs the most careful reading of long policy text, because the sandbox account refuses Sonnet 5.5. Haiku 4.5 costs a third of Sonnet's list price, so it handles short, frequent tasks. Nova 2 Lite has the lowest list price of the three, so it runs the many synthetic-citizen calls. We chose on task, access and price, then checked the choice with a blind test on the 3 sample policies: see [Model choice](docs/model-choice.md) for the results and the backup model for each tier.

## How to run it locally

Needs Node 22.12 or newer and the AWS CLI configured with the `civic-zero-sandbox-193` SSO profile.

```sh
aws sso login --profile civic-zero-sandbox-193   # repeat when Bedrock calls fail with auth_expired
npm ci
npm run datapack                                 # fetches DOSM tables into apps/api/data
npm run dev                                      # API on :8787, web on :5173
npm test                                         # Vitest in every workspace
npm run lint                                     # ESLint, including layer boundaries
npm run typecheck                                # TypeScript checks in every workspace
npm run e2e                                      # Playwright end-to-end tests at 1440 and 1280
```

Copy `.env.example` to `.env` to change the AWS profile (`AWS_PROFILE=civic-zero-sandbox-193`), region (`ap-southeast-5` by default), spending limit, or local ports. No AWS access keys are ever stored in this repo. For a compiled local run, use `npm run build` and `npm start`.

## Redeploy

Merging a reviewed PR into `development` or `main` runs `CI`, then automatically deploys on ephemeral AWS CodeBuild GitHub Actions runners (`ap-southeast-5`):

- **Trigger manually via GitHub Actions:**
  ```sh
  gh workflow run deploy-dev.yml --ref development -f waf=false
  gh workflow run deploy.yml --ref main -f waf=true
  ```
- **Manual local SSO fallback:** Build and package (`npm ci && npm run build && npm run smoke:prod && bash scripts/packageLambda.sh`), run `sam build -t infra/template.yaml`, deploy with `--profile civic-zero-sandbox-193` (passing `AiGuardrailId=dyrceqp95huc AiGuardrailVersion=2` and `AlertTopicArn`), then sync `apps/web/dist/` to `FrontendBucket` and invalidate CloudFront. Full commands are in [AWS deployment](docs/deployment/aws-deployment.md).
- **Bedrock guardrail (on every AI call):** In the code and in both deploy workflows, every Bedrock call passes guardrail `civic-zero-dev-ai-guardrail` (`dyrceqp95huc`, version 2), enforced fail-closed in `infra/template.yaml` and on AWS Lambda. It checks officer-typed inputs (Ask AI questions, Clarify answers, and Refine clause edits), runs an uploaded-document `INPUT` pre-scan (`guardrailService.ts`), and screens post-tool-call free-text outputs (`issueExplainer` and `reportWriter`). A blocked request shows a plain message and is not retried. See [Readiness setup](docs/deployment/readiness-setup.md) for the guardrail, budget, 11 alarms, 7-day log retention, and incident runbook.
- **Temporary deploy credentials:** All deployment credentials are temporary IAM roles (no static AWS keys) and will be removed after the event on **18 January 2027** (one month after the finale).

## Roll back

**In one sentence:** open a pull request that puts the files of tag `last-working-2026-12-17-v3` back on `main`, and the deploy workflow redeploys them. The tag marks the last production release the team checked.

```sh
git fetch origin --tags
git switch -c rollback/last-working origin/main
git restore --source last-working-2026-12-17-v3 --staged --worktree .
git commit -m "Roll back to last-working-2026-12-17-v3"
git push -u origin rollback/last-working
gh pr create --base main --title "Roll back to last-working-2026-12-17-v3" --body "Restores the last working version."
```

1. Merge the pull request. `CI` runs, then `Deploy Civic Zero` updates production by itself.
2. Check that the production link opens, sign in, and open one saved policy.

Do not open the pull request from the tag itself: `main` already contains it, so there would be nothing to merge. A rollback changes the code only. Saved policies and results stay as they are (verified in a 220 s dev drill: [T3 rollback drill](docs/evidence/t3-rollback-drill.md)).

## Folder map

| Folder | Holds |
|---|---|
| `packages/core` | `@civic/core`: every rule that decides an outcome (`runJourney`, `groupIssues`, `compareVersions`, `measureCoverage`, `situationCells`, DOSM evidence, CSV parsing). Pure TypeScript, no AI, no I/O. `src/types` for shapes and schemas, `src/utils` for logic. |
| `apps/api` | Hono server on Node. `src/config` reads env, `src/services` owns Bedrock, PDF extraction, storage, data pack and jobs, `src/utils` holds pure helpers, and `src/features` holds one folder per feature behind an `index.ts` door. |
| `apps/web` | React + Vite frontend. `src/features` per screen, `src/components` shared UI, `src/services` API calls, `src/hooks`, `src/constants`, `src/utils`, `src/types`, `src/navigation`, `src/config`. |
| `infra` | AWS SAM app template (`template.yaml`), manual operational readiness stack (`readiness.yaml`), and least-privilege deployer IAM policies. |
| `scripts` | One-off tooling such as `buildDataPack.ts` for building the DOSM public data pack and Lambda packaging/smoke scripts. |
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
- **AI prompts:** `apps/api/src/services/ai/prompts.ts` centralises all 11 system prompts, 4 shared rule constants and the report writer's Bahasa Malaysia rule (`REPORT_WRITER_MALAY_RULE`); per-service user-prompt formatters live beside their Zod schemas in `apps/api/src/services/ai/*.ts`.
- **A new API endpoint:** the feature folder it belongs to under `apps/api/src/features/<name>`, exported only through that feature's `index.ts`.
- **A new screen or step:** `apps/web/src/features/<name>`, exported through its `index.ts` and wired in `apps/web/src/navigation`.
- **UI copy:** `apps/web/src/constants/copy.ts` holds all screen words in plain English, except words shared by both API and web (such as `EVIDENCE_UNKNOWNS`), which live in `@civic/core`. The impact report is the one screen with a second language: its Bahasa Malaysia words sit beside the English ones (`reportWordsMs` and friends), and `apps/web/src/constants/reportTextMs.ts` puts the report text the API writes in English into Bahasa Malaysia.

A feature never imports a sibling feature, and only services read `config`; `npm run lint` enforces every boundary rule.
