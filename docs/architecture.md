# Civic Zero Architecture

Civic Zero runs in AWS Asia Pacific (Malaysia) (`ap-southeast-5`) as two isolated SAM stacks — `civic-zero` (production) and `civic-zero-dev` (development) — plus a manually deployed operational readiness stack (`infra/readiness.yaml`). The rules engine in `@civic/core` decides who is covered and who can claim; Amazon Bedrock is used only for policy reading, edge-case generation, explanations, wording suggestions, simulation, and executive report prose.

## System diagram

```mermaid
flowchart LR
  Browser["Browser (React 19 SPA)"] -->|HTTPS| CF["CloudFront + OAC"]
  CF --> WebS3["Assets S3 (Private)"]
  Browser -->|OIDC PKCE| Cognito["Cognito User Pool"]
  Browser -->|Bearer ID Token| APIGW["API Gateway (REST /prod)"]
  APIGW --> ApiLambda["API Lambda (Hono, 28s)"]
  ApiLambda -->|Async invoke| WorkerLambda["Worker Lambda (900s)"]
  ApiLambda --> DDB["DynamoDB State Table"]
  ApiLambda --> DataS3["PrivateData S3 Bucket"]
  WorkerLambda --> DDB
  WorkerLambda --> DataS3
  WorkerLambda --> Core["@civic/core (Deterministic Rules)"]
  WorkerLambda --> Bedrock["Amazon Bedrock (global profiles)"]
  CW["CloudWatch Alarms (11)"] --> AlertFn["Alert Email Lambda"]
  AlertFn --> SNS["SNS Topic"]
  SNS --> Inbox["Team Alert Inbox"]
  Budget["AWS Budget (USD 20)"] --> Inbox
```

## Components

| Component | Implementation | Role |
| --- | --- | --- |
| **Web SPA** | `apps/web` (React 19, Vite, Tailwind 4) on private S3 + CloudFront OAC + security headers | 7-step officer workflow (`Prepare → Population → Test → Issues → Refine → Results → Report`) with visible AI notices. |
| **Identity** | Amazon Cognito User Pool + Hosted UI (public client, Authorization Code + S256 PKCE) | Issues 15-minute ID/access tokens and 1-day refresh tokens; optional `LockSelfSignup=true` restricts user creation to admins. |
| **API Layer** | Regional API Gateway REST (`prod`) + `ApiFunction` Lambda (Node 22, Hono, 28 s, 100 reserved concurrency) | Verifies JWTs, enforces CORS/CSRF, validates uploads, acquires project leases, serves reads/polls, confirms readings that need no AI, and queues every AI job for the Worker. |
| **Worker** | `Worker` Lambda (Node 22, 900 s, 10 reserved concurrency, max 1 retry, SNS failure destination) | Runs every AI job: policy reading, confirming a reading with Clarify or Not-sure answers, test runs, Ask AI, fixes, amendments, and report summaries. |
| **Rules Engine** | `packages/core` (`@civic/core`, pure TypeScript) | Deterministic `runJourney`, `groupIssues`, `compareVersions`, `measureCoverage`, DOSM weighting, and CSV parsing. Zero AI and zero I/O. |
| **AI Layer** | Amazon Bedrock (`ap-southeast-5`) via 4 global inference profiles | Sonnet 4.6 (`reading`, `reasoning`), Haiku 4.5 (`fast`), Nova 2 Lite (`sim`); cross-provider backups Kimi K3 (flat 16,000-token output floor) and Nova 2 Lite (disabled for `citizenReasoner`). See [Model choice](model-choice.md) and [Blind grading rubric](model-choice-rubric.md). |
| **Alerts** | `infra/readiness.yaml` and `infra/budget.json` | 11 CloudWatch alarms (`civic-zero-readiness-*`), plain-English alert email Lambda, SNS topic for the team's alert inbox, and USD 20 monthly AWS Budget. |

## Prompt organisation

All 11 AI system prompts, 4 shared rule constants and the report writer's Bahasa Malaysia rule (`REPORT_WRITER_MALAY_RULE`, added when the officer asks for the impact report in Bahasa Malaysia) live in `apps/api/src/services/ai/prompts.ts`. Each per-service user-prompt formatter sits beside its Zod output schema in `apps/api/src/services/ai/*.ts` (and `apps/api/src/services/pdfService.ts` for PDF vision).

## How one request flows

Example: starting a policy test run (`POST /api/projects/:id/runs`) in AWS:

1. **Auth & Edge:** The browser sends the Cognito ID token to API Gateway. The Cognito authoriser validates pool membership; `ApiFunction` independently verifies the JWT signature, issuer, audience, token use, and expiry, deriving `ownerId` solely from `sub`.
2. **Lease & Queue:** `ApiFunction` checks the project exists under `ownerId`, acquires an atomic DynamoDB project lease (16-minute expiry preventing concurrent runs), persists the prepared job input, invokes `Worker` asynchronously with `{ owner, id }`, and returns `{ jobId }` within API Gateway's 28 s window.
3. **Deterministic + AI Execution:** `Worker` claims the job atomically (suppressing duplicate async deliveries) and runs up to 3 rounds:
   - Round 1 evaluates pairwise synthetic citizens (or private CSV rows loaded from `PrivateData`) locally through `@civic/core`'s `runJourney`.
   - Rounds 2–3 reserve estimated microdollars in DynamoDB, call Bedrock with aggregate counts and rule text only (never raw CSV rows) to propose edge-case citizens, and re-run `runJourney`.
4. **Persist & Poll:** After each round, `Worker` writes updated project state to DynamoDB (spilling bodies > 300 KB to immutable S3 objects), appends job progress events, and reconciles actual token cost. The browser polls authenticated job status until terminal completion.

*(In local development, the same Hono app runs on loopback with in-memory SSE jobs and atomic file storage in `apps/api/.data`.)*

## Where data lives

- **Frontend bundle:** Private S3 bucket (`Assets`, AES-256, Block Public Access, HTTPS-only, versioning enabled, OAC scoped to the distribution ARN). Non-current versions expire after 30 days; unreferenced hashed bundles under `assets/` expire after 90 days.
- **Project state, leases, jobs, and spend counters:** DynamoDB `State` table (`PAY_PER_REQUEST`, SSE enabled, Point-in-Time Recovery enabled, `Retain` deletion policy). Every item key is prefixed by the verified Cognito `sub`. Job and event items expire automatically after 1 day via TTL (`expires`).
- **Large project snapshots & private CSV uploads:** Private S3 bucket (`PrivateData`, AES-256, versioning enabled, HTTPS-only, `Retain` policy). Raw CSV uploads stay isolated at `users/<ownerId>/uploads/<projectId>.json` and are never sent to Bedrock. Temporary job inputs expire after 30 days; non-current versions expire after 30 days.
- **Cross-Region AI inference note:** Bedrock uses global inference profiles (`global.*`), so prompt evaluation may traverse supported AWS Regions outside Malaysia. Confirm data residency approval before uploading live personal data.

## Security and cost controls

- **Tenant isolation & web security:** Owner identity always comes from verified JWT `sub`, never client parameters. Strict CORS allowlist (`WEB_ORIGIN` / `ALLOWED_ORIGINS`), CSRF origin checks on writes, CloudFront security headers in `infra/template.yaml` (HSTS, `X-Frame-Options: DENY`, `nosniff`, strict CSP allowing only Cognito and API `connect-src`), safe React plain-text rendering, and 15-minute Cognito ID/access tokens.
- **Upload & input guards:** Hosted uploads are capped at 4 MiB (`.docx`, `.txt`, `.md` 4 MB; `.pdf` 4 MB locally), with magic-byte checks, `.docx` uncompressed size checks (40 MB cap against zip bombs), a 300,000-character extracted-text cap before any AI call, and length limits on Ask AI (500 chars) and Clarify answers (1,000 chars).
- **AI safeguards:** The rules engine decides who is covered and who can claim. The AI citizen simulation can only make a result stricter: it can mark a citizen who passed every check as Blocked or Unclear, and only when it names the clause and the reason. It can never make anyone eligible. An officer reviews AI suggestions. In the code and in both deploy workflows, every Bedrock Converse call passes guardrail `civic-zero-dev-ai-guardrail` (`dyrceqp95huc`, version 2), failing closed in `infra/template.yaml` and on AWS Lambda (`requireGuardrail` in `apps/api/src/config/env.ts`). Guardrail v2 enforces 4 Denied Topics, 6 Content Filters, profanity filtering, and input/output PII anonymisation (`EMAIL`, `PHONE`, cards, credentials, Malaysian NRIC). Officer-typed inputs (Ask AI questions, Clarify answers, and `rereadClauses` edits) go in `guardContent`; uploaded documents undergo an `ApplyGuardrail` `INPUT` pre-scan (`guardrailService.ts`, refusing on prompt attacks), and free-text outputs from `issueExplainer` and `reportWriter` undergo post-tool-call `OUTPUT` screening (refusing on high-confidence content-filter blocks). Screens showing AI wording and AI-simulated citizens carry a visible fallibility notice.
- **Spend limits & throttling:** Every Bedrock call runs on demand ([C3 evidence](evidence/README.md#c3-no-provisioned-throughput)) and atomically reserves estimated microdollars (model tokens plus guardrail text-unit charges) in DynamoDB against three caps — global (prod USD 10, dev USD 8), per-user (prod USD 2, dev USD 5), and per-run (USD 1) — returning HTTP `429` before invocation if any cap would be exceeded. In `infra/template.yaml`, API Gateway throttles at 25 req/s (burst 50) stage-wide and 2 req/s (burst 5) on the four AI-starting POST routes; the production deploy workflow enables regional WAF (`EnableWaf=true`: `CivicRate` 600 req/5 min and `CivicAiWriteRate` 100 POST/5 min per IP), and Lambda concurrency is bounded (`ApiFunction: 100`, `Worker: 10`).
- **Observability & credentials:** A USD 20 monthly AWS Budget (`IncludeCredit: false`; alerts at 50%, 75%, and 100% actual plus 80% forecasted) and 11 CloudWatch alarms (`civic-zero-readiness-*`: 6 prod/dev error alarms, 4 prod operational alarms for Worker throttles, API throttles, API p95 duration > 22 s, and API Gateway 4XX >= 25 in 5 min routed via `civic-zero-readiness-alert-email` to the team's alert inbox, plus the `alert-email-failed` meta-alarm direct to SNS). A background job that fails due to a system fault counts as a Worker error. `infra/template.yaml` manages `/aws/lambda/civic-zero-api`, `/aws/lambda/civic-zero-worker`, and the dev pair (`/aws/lambda/civic-zero-dev-api`, `/aws/lambda/civic-zero-dev-worker`) with 7-day retention; `infra/readiness.yaml` manages `/aws/lambda/civic-zero-readiness-alert-email` with 7-day retention, and the CodeBuild and earlier generated-name Lambda log groups carry 7-day retention ([C5 log evidence](evidence/c5-sample-log.txt), [readiness-setup.md](deployment/readiness-setup.md)). Production logs omit raw error text (`errorParser.ts`). Deployments use temporary least-privilege IAM roles via CodeBuild (no static keys), scheduled for removal on **18 January 2027**, and CI runs secret scanning (`gitleaks`) on every PR and push.
